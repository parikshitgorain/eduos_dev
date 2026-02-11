const { v4: uuidv4 } = require('uuid');
const fs = require('fs').promises;
const path = require('path');
const archiver = require('archiver');
const { createWriteStream } = require('fs');
const db = require('../config/database');

/**
 * OneRoster v1.1 Export Service
 * Generates OneRoster-compliant exports in CSV and JSON formats
 */

/**
 * Generate OneRoster export
 * @param {string} tenantId - Tenant ID
 * @param {string} format - Export format ('csv' or 'json')
 * @returns {Promise<Object>} Export metadata
 */
async function generateOneRosterExport(tenantId, format = 'csv') {
  if (!['csv', 'json'].includes(format)) {
    throw new Error('Invalid format. Must be "csv" or "json"');
  }

  const exportId = uuidv4();
  const exportDir = path.join(process.cwd(), 'exports');
  
  // Ensure exports directory exists
  await fs.mkdir(exportDir, { recursive: true });

  // Fetch data from database
  const orgs = await db('institutions').where({ tenant_id: tenantId }).select('*');
  const users = await db('users').where({ tenant_id: tenantId }).select('*');
  const courses = await db('courses').where({ tenant_id: tenantId }).select('*');
  const classes = await db('classes').where({ tenant_id: tenantId }).select('*');
  const enrollments = await db('enrollments').where({ tenant_id: tenantId }).select('*');

  if (format === 'csv') {
    return await generateCSVExport(exportId, exportDir, { orgs, users, courses, classes, enrollments });
  } else {
    return await generateJSONExport(exportId, exportDir, { orgs, users, courses, classes, enrollments });
  }
}

/**
 * Generate CSV export with ZIP archive
 */
async function generateCSVExport(exportId, exportDir, data) {
  const { orgs, users, courses, classes, enrollments } = data;
  
  const files = {
    'orgs.csv': generateOrgsCSV(orgs),
    'users.csv': generateUsersCSV(users),
    'courses.csv': generateCoursesCSV(courses),
    'classes.csv': generateClassesCSV(classes),
    'enrollments.csv': generateEnrollmentsCSV(enrollments),
    'manifest.csv': generateManifest()
  };

  const outputPath = path.join(exportDir, `oneroster_${exportId}.zip`);
  const output = createWriteStream(outputPath);
  const archive = archiver('zip', { zlib: { level: 9 } });

  return new Promise((resolve, reject) => {
    output.on('close', () => {
      resolve({
        export_id: exportId,
        format: 'csv',
        file_path: outputPath,
        download_url: `/api/v1/oneroster/exports/${exportId}/download`,
        size_bytes: archive.pointer()
      });
    });

    archive.on('error', (err) => {
      reject(err);
    });

    archive.pipe(output);

    // Add files to archive
    for (const [filename, content] of Object.entries(files)) {
      archive.append(content, { name: filename });
    }

    archive.finalize();
  });
}

/**
 * Generate JSON export
 */
async function generateJSONExport(exportId, exportDir, data) {
  const { orgs, users, courses, classes, enrollments } = data;
  
  const jsonExport = {
    orgs: orgs.map(transformToOneRosterOrg),
    users: users.map(transformToOneRosterUser),
    courses: courses.map(transformToOneRosterCourse),
    classes: classes.map(transformToOneRosterClass),
    enrollments: enrollments.map(transformToOneRosterEnrollment)
  };

  const outputPath = path.join(exportDir, `oneroster_${exportId}.json`);
  await fs.writeFile(outputPath, JSON.stringify(jsonExport, null, 2));

  const stats = await fs.stat(outputPath);

  return {
    export_id: exportId,
    format: 'json',
    file_path: outputPath,
    download_url: `/api/v1/oneroster/exports/${exportId}/download`,
    size_bytes: stats.size
  };
}

/**
 * Generate Orgs CSV
 */
function generateOrgsCSV(orgs) {
  const headers = 'sourcedId,status,dateLastModified,name,type,identifier,parentSourcedId\n';
  const rows = orgs.map(org => {
    return [
      org.institution_id || '',
      org.status === 'active' ? 'active' : 'tobedeleted',
      org.updated_at ? new Date(org.updated_at).toISOString() : '',
      escapeCSV(org.name || ''),
      'school',
      org.external_id || '',
      org.parent_id || ''
    ].join(',');
  }).join('\n');

  return headers + rows;
}

/**
 * Generate Users CSV
 */
function generateUsersCSV(users) {
  const headers = 'sourcedId,status,dateLastModified,enabledUser,orgSourcedIds,role,username,userIds,givenName,familyName,middleName,identifier,email,sms,phone,agentSourcedIds,grades\n';
  const rows = users.map(u => {
    return [
      u.user_id || '',
      u.status === 'active' ? 'active' : 'tobedeleted',
      u.updated_at ? new Date(u.updated_at).toISOString() : '',
      u.status === 'active' ? 'true' : 'false',
      u.institution_id || '',
      mapRoleToOneRoster(u.role),
      escapeCSV(u.username || ''),
      u.external_id || '',
      escapeCSV(u.first_name || ''),
      escapeCSV(u.last_name || ''),
      escapeCSV(u.middle_name || ''),
      u.national_id || '',
      u.email || '',
      u.phone || '',
      u.phone || '',
      u.guardian_ids ? u.guardian_ids.join(',') : '',
      u.grade_level || ''
    ].join(',');
  }).join('\n');

  return headers + rows;
}

/**
 * Generate Courses CSV
 */
function generateCoursesCSV(courses) {
  const headers = 'sourcedId,status,dateLastModified,schoolYearSourcedId,title,courseCode,grades,orgSourcedId,subjects,subjectCodes\n';
  const rows = courses.map(c => {
    return [
      c.course_id || '',
      c.status === 'active' ? 'active' : 'tobedeleted',
      c.updated_at ? new Date(c.updated_at).toISOString() : '',
      c.school_year_id || '',
      escapeCSV(c.title || ''),
      c.course_code || '',
      c.grade_levels ? c.grade_levels.join(',') : '',
      c.institution_id || '',
      escapeCSV(c.subject || ''),
      c.subject_code || ''
    ].join(',');
  }).join('\n');

  return headers + rows;
}

/**
 * Generate Classes CSV
 */
function generateClassesCSV(classes) {
  const headers = 'sourcedId,status,dateLastModified,title,grades,courseSourcedId,classCode,classType,location,schoolSourcedId,termSourcedIds,subjects,subjectCodes,periods\n';
  const rows = classes.map(cls => {
    return [
      cls.class_id || '',
      cls.status === 'active' ? 'active' : 'tobedeleted',
      cls.updated_at ? new Date(cls.updated_at).toISOString() : '',
      escapeCSV(cls.title || ''),
      cls.grade_levels ? cls.grade_levels.join(',') : '',
      cls.course_id || '',
      cls.class_code || '',
      cls.class_type || 'scheduled',
      escapeCSV(cls.location || ''),
      cls.institution_id || '',
      cls.term_ids ? cls.term_ids.join(',') : '',
      escapeCSV(cls.subject || ''),
      cls.subject_code || '',
      cls.periods ? cls.periods.join(',') : ''
    ].join(',');
  }).join('\n');

  return headers + rows;
}

/**
 * Generate Enrollments CSV
 */
function generateEnrollmentsCSV(enrollments) {
  const headers = 'sourcedId,status,dateLastModified,classSourcedId,schoolSourcedId,userSourcedId,role,primary,beginDate,endDate\n';
  const rows = enrollments.map(e => {
    return [
      e.enrollment_id || '',
      e.status === 'active' ? 'active' : 'tobedeleted',
      e.updated_at ? new Date(e.updated_at).toISOString() : '',
      e.class_id || '',
      e.institution_id || '',
      e.user_id || '',
      mapRoleToOneRoster(e.role),
      e.is_primary ? 'true' : 'false',
      e.start_date ? new Date(e.start_date).toISOString().split('T')[0] : '',
      e.end_date ? new Date(e.end_date).toISOString().split('T')[0] : ''
    ].join(',');
  }).join('\n');

  return headers + rows;
}

/**
 * Generate Manifest CSV
 */
function generateManifest() {
  const manifest = {
    'manifest.version': '1.1',
    'oneroster.version': '1.1',
    'file.orgs': 'bulk',
    'file.users': 'bulk',
    'file.courses': 'bulk',
    'file.classes': 'bulk',
    'file.enrollments': 'bulk'
  };

  return Object.entries(manifest)
    .map(([key, value]) => `${key},${value}`)
    .join('\n');
}

/**
 * Transform to OneRoster Org format
 */
function transformToOneRosterOrg(org) {
  return {
    sourcedId: org.institution_id,
    status: org.status === 'active' ? 'active' : 'tobedeleted',
    dateLastModified: org.updated_at ? new Date(org.updated_at).toISOString() : null,
    name: org.name,
    type: 'school',
    identifier: org.external_id || null,
    parentSourcedId: org.parent_id || null
  };
}

/**
 * Transform to OneRoster User format
 */
function transformToOneRosterUser(user) {
  return {
    sourcedId: user.user_id,
    status: user.status === 'active' ? 'active' : 'tobedeleted',
    dateLastModified: user.updated_at ? new Date(user.updated_at).toISOString() : null,
    enabledUser: user.status === 'active',
    orgSourcedIds: [user.institution_id],
    role: mapRoleToOneRoster(user.role),
    username: user.username,
    userIds: user.external_id || null,
    givenName: user.first_name,
    familyName: user.last_name,
    middleName: user.middle_name || null,
    identifier: user.national_id || null,
    email: user.email,
    sms: user.phone || null,
    phone: user.phone || null,
    agentSourcedIds: user.guardian_ids || [],
    grades: user.grade_level ? [user.grade_level] : []
  };
}

/**
 * Transform to OneRoster Course format
 */
function transformToOneRosterCourse(course) {
  return {
    sourcedId: course.course_id,
    status: course.status === 'active' ? 'active' : 'tobedeleted',
    dateLastModified: course.updated_at ? new Date(course.updated_at).toISOString() : null,
    schoolYearSourcedId: course.school_year_id || null,
    title: course.title,
    courseCode: course.course_code,
    grades: course.grade_levels || [],
    orgSourcedId: course.institution_id,
    subjects: course.subject || null,
    subjectCodes: course.subject_code || null
  };
}

/**
 * Transform to OneRoster Class format
 */
function transformToOneRosterClass(cls) {
  return {
    sourcedId: cls.class_id,
    status: cls.status === 'active' ? 'active' : 'tobedeleted',
    dateLastModified: cls.updated_at ? new Date(cls.updated_at).toISOString() : null,
    title: cls.title,
    grades: cls.grade_levels || [],
    courseSourcedId: cls.course_id,
    classCode: cls.class_code,
    classType: cls.class_type || 'scheduled',
    location: cls.location || null,
    schoolSourcedId: cls.institution_id,
    termSourcedIds: cls.term_ids || [],
    subjects: cls.subject || null,
    subjectCodes: cls.subject_code || null,
    periods: cls.periods || []
  };
}

/**
 * Transform to OneRoster Enrollment format
 */
function transformToOneRosterEnrollment(enrollment) {
  return {
    sourcedId: enrollment.enrollment_id,
    status: enrollment.status === 'active' ? 'active' : 'tobedeleted',
    dateLastModified: enrollment.updated_at ? new Date(enrollment.updated_at).toISOString() : null,
    classSourcedId: enrollment.class_id,
    schoolSourcedId: enrollment.institution_id,
    userSourcedId: enrollment.user_id,
    role: mapRoleToOneRoster(enrollment.role),
    primary: enrollment.is_primary || false,
    beginDate: enrollment.start_date ? new Date(enrollment.start_date).toISOString().split('T')[0] : null,
    endDate: enrollment.end_date ? new Date(enrollment.end_date).toISOString().split('T')[0] : null
  };
}

/**
 * Map internal role to OneRoster role
 */
function mapRoleToOneRoster(role) {
  const roleMap = {
    'student': 'student',
    'teacher': 'teacher',
    'admin': 'administrator',
    'guardian': 'parent',
    'counselor': 'aide',
    'staff': 'aide'
  };

  return roleMap[role] || 'student';
}

/**
 * Escape CSV values
 */
function escapeCSV(value) {
  if (!value) return '';
  const stringValue = String(value);
  if (stringValue.includes(',') || stringValue.includes('"') || stringValue.includes('\n')) {
    return `"${stringValue.replace(/"/g, '""')}"`;
  }
  return stringValue;
}

/**
 * Get export by ID
 */
async function getExport(exportId) {
  const exportDir = path.join(process.cwd(), 'exports');
  const csvPath = path.join(exportDir, `oneroster_${exportId}.zip`);
  const jsonPath = path.join(exportDir, `oneroster_${exportId}.json`);

  try {
    const csvStats = await fs.stat(csvPath);
    return {
      export_id: exportId,
      format: 'csv',
      file_path: csvPath,
      size_bytes: csvStats.size
    };
  } catch (err) {
    // Try JSON
    try {
      const jsonStats = await fs.stat(jsonPath);
      return {
        export_id: exportId,
        format: 'json',
        file_path: jsonPath,
        size_bytes: jsonStats.size
      };
    } catch (jsonErr) {
      throw new Error('Export not found');
    }
  }
}

/**
 * Delete export
 */
async function deleteExport(exportId) {
  const exportDir = path.join(process.cwd(), 'exports');
  const csvPath = path.join(exportDir, `oneroster_${exportId}.zip`);
  const jsonPath = path.join(exportDir, `oneroster_${exportId}.json`);

  try {
    await fs.unlink(csvPath);
  } catch (err) {
    // Ignore if file doesn't exist
  }

  try {
    await fs.unlink(jsonPath);
  } catch (err) {
    // Ignore if file doesn't exist
  }

  return { success: true };
}

module.exports = {
  generateOneRosterExport,
  getExport,
  deleteExport
};
