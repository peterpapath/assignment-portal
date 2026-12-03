import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../src/app.js';
import { createAdminApp } from '../src/adminApp.js';

describe('Assignment Portal API', () => {
  let server;
  let baseUrl;
  let tempDir;
  let db;

  let teacherToken;
  let studentToken;
  let assignmentId;
  let submissionId;
  let adminServer;
  let adminBaseUrl;
  let adminDb;
  let adminToken;
  let forumPostId;

  const VPN_KEY = 'test-vpn-key';

  before(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'assignment-portal-test-'));
    const dbPath = path.join(tempDir, 'test.sqlite');
    const uploadDir = path.join(tempDir, 'uploads');

    const created = createApp({
      dbPath,
      uploadDir,
      jwtSecret: 'test-secret',
      teacherInviteCode: 'TEACH-TEST',
    });
    db = created.db;

    await new Promise((resolve) => {
      server = created.app.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });

    const createdAdmin = createAdminApp({
      dbPath,
      uploadDir,
      adminJwtSecret: 'admin-test-secret',
      adminVpnKey: VPN_KEY,
      adminAllowedIps: ['127.0.0.1', '::1'],
      adminEmail: 'admin@portal.internal',
      adminPassword: 'AdminTestPassword1!',
    });
    adminDb = createdAdmin.db;

    await new Promise((resolve) => {
      adminServer = createdAdmin.app.listen(0, '127.0.0.1', () => {
        const { port } = adminServer.address();
        adminBaseUrl = `http://127.0.0.1:${port}`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    if (adminServer) {
      await new Promise((resolve) => adminServer.close(resolve));
    }
    if (db) {
      db.close();
    }
    if (adminDb) {
      adminDb.close();
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('rejects teacher registration without valid invite code', async () => {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Prof. Ada',
        email: 'ada@school.edu',
        password: 'password123',
        role: 'teacher',
        inviteCode: 'WRONG',
      }),
    });
    assert.equal(res.status, 403);
  });

  it('registers teacher and student, and enforces portal roles on login', async () => {
    const teacherRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Prof. Ada',
        email: 'ada@school.edu',
        password: 'password123',
        role: 'teacher',
        inviteCode: 'TEACH-TEST',
      }),
    });
    assert.equal(teacherRes.status, 201);
    const teacherData = await teacherRes.json();
    teacherToken = teacherData.token;
    assert.equal(teacherData.user.role, 'teacher');

    const studentRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Grace Hopper',
        email: 'grace@student.edu',
        password: 'password123',
        role: 'student',
      }),
    });
    assert.equal(studentRes.status, 201);
    const studentData = await studentRes.json();
    studentToken = studentData.token;
    assert.equal(studentData.user.role, 'student');

    // Cross-portal login rejection
    const crossLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'grace@student.edu',
        password: 'password123',
        portalRole: 'teacher',
      }),
    });
    assert.equal(crossLogin.status, 403);

    // Valid student login
    const validLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'grace@student.edu',
        password: 'password123',
        portalRole: 'student',
      }),
    });
    assert.equal(validLogin.status, 200);
  });

  it('allows teacher to create assignment and prevents student from creating one', async () => {
    const forbiddenRes = await fetch(`${baseUrl}/api/assignments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ title: 'Unauthorized', maxScore: 100 }),
    });
    assert.equal(forbiddenRes.status, 403);

    const createRes = await fetch(`${baseUrl}/api/assignments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        title: 'Lab 1: Algorithms',
        description: 'Submit your solution as a PDF or TXT file.',
        dueDate: '2026-12-20',
        maxScore: 100,
      }),
    });
    assert.equal(createRes.status, 201);
    const data = await createRes.json();
    assignmentId = data.assignment.id;
    assert.equal(data.assignment.title, 'Lab 1: Algorithms');
  });

  it('allows student to upload assignment file, teacher to download and grade it', async () => {
    const form = new FormData();
    form.append('assignmentId', String(assignmentId));
    form.append('notes', 'Here is my submission.');
    form.append('file', new Blob(['Hello World Solution'], { type: 'text/plain' }), 'solution.txt');

    const uploadRes = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: form,
    });
    assert.equal(uploadRes.status, 201);
    const uploadData = await uploadRes.json();
    submissionId = uploadData.submission.id;
    assert.equal(uploadData.submission.status, 'submitted');

    // Teacher lists submissions
    const listRes = await fetch(`${baseUrl}/api/submissions/assignment/${assignmentId}`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(listRes.status, 200);
    const listData = await listRes.json();
    assert.equal(listData.submissions.length, 1);
    assert.equal(listData.submissions[0].studentEmail, 'grace@student.edu');

    // Teacher downloads file
    const downloadRes = await fetch(`${baseUrl}/api/submissions/${submissionId}/download`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(downloadRes.status, 200);
    assert.equal(await downloadRes.text(), 'Hello World Solution');

    // Teacher grades submission
    const gradeRes = await fetch(`${baseUrl}/api/submissions/${submissionId}/grade`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({ score: 95, feedback: 'Great work!' }),
    });
    assert.equal(gradeRes.status, 200);
    const gradeData = await gradeRes.json();
    assert.equal(gradeData.submission.score, 95);
    assert.equal(gradeData.submission.status, 'graded');

    // Student sees grade on assignments list
    const studentListRes = await fetch(`${baseUrl}/api/assignments`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(studentListRes.status, 200);
    const studentList = await studentListRes.json();
    assert.equal(studentList.assignments[0].submission.score, 95);
    assert.equal(studentList.assignments[0].submission.feedback, 'Great work!');

    // Student cannot resubmit after grading
    const resubmitForm = new FormData();
    resubmitForm.append('assignmentId', String(assignmentId));
    resubmitForm.append('file', new Blob(['Updated'], { type: 'text/plain' }), 'solution2.txt');
    const resubmitRes = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` },
      body: resubmitForm,
    });
    assert.equal(resubmitRes.status, 409);
  });

  it('supports forum posts and replies with author name and role', async () => {
    const postRes = await fetch(`${baseUrl}/api/forums`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({
        topic: 'Homework Help',
        subject: 'Clarification on Lab 1',
        body: 'Can we use standard library helpers?',
      }),
    });
    assert.equal(postRes.status, 201);
    const postData = await postRes.json();
    forumPostId = postData.post.id;
    assert.equal(postData.post.authorName, 'Grace Hopper');
    assert.equal(postData.post.authorRole, 'student');

    const replyRes = await fetch(`${baseUrl}/api/forums/${forumPostId}/replies`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${teacherToken}`,
      },
      body: JSON.stringify({
        body: 'Yes, standard library helpers are allowed!',
      }),
    });
    assert.equal(replyRes.status, 201);
    const replyData = await replyRes.json();
    assert.equal(replyData.reply.authorName, 'Prof. Ada');
    assert.equal(replyData.reply.authorRole, 'teacher');

    const threadRes = await fetch(`${baseUrl}/api/forums/${forumPostId}`, {
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    assert.equal(threadRes.status, 200);
    const threadData = await threadRes.json();
    assert.equal(threadData.replies.length, 1);
  });

  it('blocks hidden admin backend without VPN key and allows admin operations with VPN key', async () => {
    // Public portal rejects admin login
    const publicAdminLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'admin@portal.internal',
        password: 'AdminTestPassword1!',
      }),
    });
    assert.equal(publicAdminLogin.status, 403);

    // Hidden admin backend rejects without X-VPN-Tunnel-Key
    const noVpnRes = await fetch(`${adminBaseUrl}/admin/health`);
    assert.equal(noVpnRes.status, 403);

    // Admin logs in with valid VPN key
    const adminLoginRes = await fetch(`${adminBaseUrl}/admin/auth/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-VPN-Tunnel-Key': VPN_KEY,
      },
      body: JSON.stringify({
        email: 'admin@portal.internal',
        password: 'AdminTestPassword1!',
      }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminLoginData = await adminLoginRes.json();
    adminToken = adminLoginData.token;
    assert.equal(adminLoginData.user.role, 'admin');

    // Admin lists users and edits student account (suspend)
    const usersRes = await fetch(`${adminBaseUrl}/admin/users`, {
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'X-VPN-Tunnel-Key': VPN_KEY,
      },
    });
    assert.equal(usersRes.status, 200);
    const usersData = await usersRes.json();
    const studentUser = usersData.users.find((u) => u.email === 'grace@student.edu');
    assert.ok(studentUser);

    const suspendRes = await fetch(`${adminBaseUrl}/admin/users/${studentUser.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
        'X-VPN-Tunnel-Key': VPN_KEY,
      },
      body: JSON.stringify({ fullName: 'Grace H.', isActive: false }),
    });
    assert.equal(suspendRes.status, 200);
    const suspended = await suspendRes.json();
    assert.equal(suspended.user.isActive, false);
    assert.equal(suspended.user.fullName, 'Grace H.');

    // Suspended student cannot log in
    const blockedStudentLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'grace@student.edu',
        password: 'password123',
        portalRole: 'student',
      }),
    });
    assert.equal(blockedStudentLogin.status, 403);

    // Admin deletes forum post
    const delForumRes = await fetch(`${adminBaseUrl}/admin/forums/${forumPostId}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${adminToken}`,
        'X-VPN-Tunnel-Key': VPN_KEY,
      },
    });
    assert.equal(delForumRes.status, 200);

    const checkForumRes = await fetch(`${baseUrl}/api/forums/${forumPostId}`, {
      headers: { Authorization: `Bearer ${teacherToken}` },
    });
    assert.equal(checkForumRes.status, 404);
  });
});
