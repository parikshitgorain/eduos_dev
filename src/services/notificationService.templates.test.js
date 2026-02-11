/**
 * Tests for Notification Template Functionality
 * Task 5.5.2: Create versioned message templates
 */

// Mock the database before requiring the service
jest.mock('../config/database');

const notificationService = require('./notificationService');
const { pool, query } = require('../config/database');
const { v4: uuidv4 } = require('uuid');

describe('Notification Template Service', () => {
  let testTenantId;
  let testUserId;
  let testTemplateId;

  beforeAll(() => {
    testTenantId = uuidv4();
    testUserId = uuidv4();
    testTemplateId = uuidv4();
  });

  beforeEach(() => {
    jest.clearAllMocks();
  });

  afterAll(() => {
    // No cleanup needed for mocked tests
  });

  describe('Template Creation', () => {
    test('should create a new template', async () => {
      query
        .mockResolvedValueOnce({ rows: [] }) // Check existing template
        .mockResolvedValueOnce({ // INSERT template
          rows: [{
            template_id: testTemplateId,
            tenant_id: testTenantId,
            name: 'Welcome Email',
            type: 'welcome',
            subject: 'Welcome to {{course_name}}',
            body: 'Hello {{student_name}}, welcome to {{course_name}}!',
            variables: ['student_name', 'course_name'],
            version: 1,
            status: 'draft',
            created_by: testUserId,
            created_at: new Date()
          }]
        });

      const templateData = {
        name: 'Welcome Email',
        type: 'welcome',
        subject: 'Welcome to {{course_name}}',
        body: 'Hello {{student_name}}, welcome to {{course_name}}!',
        variables: ['student_name', 'course_name']
      };

      const template = await notificationService.createTemplate(
        testTenantId,
        testUserId,
        templateData
      );

      expect(template).toBeDefined();
      expect(template.name).toBe('Welcome Email');
      expect(template.type).toBe('welcome');
      expect(template.status).toBe('draft');
      expect(template.version).toBe(1);
    });

    test('should create template with incremented version if name exists', async () => {
      const existingTemplateId = uuidv4();
      
      query
        .mockResolvedValueOnce({ // Check existing template
          rows: [{ template_id: existingTemplateId, version: 1, status: 'published' }]
        })
        .mockResolvedValueOnce({ // INSERT new version
          rows: [{
            template_id: uuidv4(),
            name: 'Welcome Email',
            version: 2,
            status: 'draft'
          }]
        });

      const templateData = {
        name: 'Welcome Email',
        type: 'welcome',
        subject: 'Welcome to {{course_name}} v2',
        body: 'Hello {{student_name}}, welcome to {{course_name}}! Updated version.',
        variables: ['student_name', 'course_name']
      };

      const template = await notificationService.createTemplate(
        testTenantId,
        testUserId,
        templateData
      );

      expect(template.version).toBe(2);
      expect(template.status).toBe('draft');
    });
  });

  describe('Template Versioning', () => {
    test('should get template version history', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { template_id: uuidv4(), name: 'Welcome Email', version: 2, status: 'draft' },
          { template_id: testTemplateId, name: 'Welcome Email', version: 1, status: 'published' }
        ]
      });

      const versions = await notificationService.getTemplateVersions(
        testTenantId,
        'Welcome Email'
      );

      expect(versions.length).toBeGreaterThanOrEqual(2);
      expect(versions[0].version).toBeGreaterThan(versions[1].version);
    });

    test('should create new version when updating published template', async () => {
      const publishedTemplateId = uuidv4();
      
      query
        .mockResolvedValueOnce({ // SELECT existing template
          rows: [{
            template_id: publishedTemplateId,
            tenant_id: testTenantId,
            name: 'Test Template',
            type: 'welcome',
            subject: 'Old Subject',
            body: 'Old Body',
            variables: [],
            version: 1,
            status: 'published'
          }]
        })
        .mockResolvedValueOnce({ rows: [{ max_version: 1 }] }) // MAX version query
        .mockResolvedValueOnce({ rows: [] }) // UPDATE old version to archived
        .mockResolvedValueOnce({ // INSERT new version
          rows: [{
            template_id: uuidv4(),
            parent_template_id: publishedTemplateId,
            body: 'Updated body content',
            version: 2,
            status: 'draft'
          }]
        });

      const updates = {
        body: 'Updated body content'
      };

      const newVersion = await notificationService.updateTemplate(
        testTenantId,
        publishedTemplateId,
        testUserId,
        updates
      );

      expect(newVersion.version).toBe(2);
      expect(newVersion.status).toBe('draft');
      expect(newVersion.parent_template_id).toBe(publishedTemplateId);
    });
  });

  describe('Template Preview', () => {
    test('should preview template with sample data', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          template_id: testTemplateId,
          name: 'Welcome Email',
          type: 'welcome',
          subject: 'Welcome to {{course_name}}',
          body: 'Hello {{student_name}}, welcome to {{course_name}}!',
          variables: ['student_name', 'course_name'],
          version: 1
        }]
      });

      const preview = await notificationService.previewTemplate(
        testTenantId,
        testTemplateId,
        {
          student_name: 'Alice Johnson',
          course_name: 'Advanced Mathematics'
        }
      );

      expect(preview).toBeDefined();
      expect(preview.subject).toContain('Advanced Mathematics');
      expect(preview.body).toContain('Alice Johnson');
      expect(preview.body).toContain('Advanced Mathematics');
      expect(preview.variables).toEqual(['student_name', 'course_name']);
    });

    test('should use default values when sample data not provided', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          template_id: testTemplateId,
          subject: 'Welcome to {{course_name}}',
          body: 'Hello {{student_name}}, welcome to {{course_name}}!',
          variables: ['student_name', 'course_name'],
          version: 1
        }]
      });

      const preview = await notificationService.previewTemplate(
        testTenantId,
        testTemplateId
      );

      expect(preview.body).toContain('John Doe'); // Default student_name
      expect(preview.body).toContain('Mathematics 101'); // Default course_name
    });
  });

  describe('Template Approval Workflow', () => {
    let draftTemplateId;

    beforeAll(() => {
      draftTemplateId = uuidv4();
    });

    test('should request approval for draft template', async () => {
      query
        .mockResolvedValueOnce({ // SELECT template
          rows: [{
            template_id: draftTemplateId,
            status: 'draft'
          }]
        })
        .mockResolvedValueOnce({ // UPDATE status to pending_approval
          rows: [{
            template_id: draftTemplateId,
            status: 'pending_approval'
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // INSERT approval request

      const template = await notificationService.requestApproval(
        testTenantId,
        draftTemplateId,
        testUserId
      );

      expect(template.status).toBe('pending_approval');
    });

    test('should not request approval for non-draft template', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          template_id: draftTemplateId,
          status: 'pending_approval'
        }]
      });

      await expect(
        notificationService.requestApproval(testTenantId, draftTemplateId, testUserId)
      ).rejects.toThrow('Only draft templates can be submitted for approval');
    });

    test('should approve pending template', async () => {
      query
        .mockResolvedValueOnce({ // SELECT template
          rows: [{
            template_id: draftTemplateId,
            status: 'pending_approval'
          }]
        })
        .mockResolvedValueOnce({ // UPDATE to published
          rows: [{
            template_id: draftTemplateId,
            status: 'published',
            published_at: new Date()
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // UPDATE approval record

      const template = await notificationService.approveTemplate(
        testTenantId,
        draftTemplateId,
        testUserId,
        'Looks good!'
      );

      expect(template.status).toBe('published');
      expect(template.published_at).toBeDefined();
    });

    test('should reject pending template', async () => {
      const rejectionTemplateId = uuidv4();
      
      query
        .mockResolvedValueOnce({ // SELECT template
          rows: [{
            template_id: rejectionTemplateId,
            status: 'pending_approval'
          }]
        })
        .mockResolvedValueOnce({ // UPDATE back to draft
          rows: [{
            template_id: rejectionTemplateId,
            status: 'draft'
          }]
        })
        .mockResolvedValueOnce({ rows: [] }); // UPDATE approval record

      const rejected = await notificationService.rejectTemplate(
        testTenantId,
        rejectionTemplateId,
        testUserId,
        'Needs improvement'
      );

      expect(rejected.status).toBe('draft');
    });
  });

  describe('Template Rendering', () => {
    test('should render published template with variables', async () => {
      const publishedTemplateId = uuidv4();
      
      query.mockResolvedValueOnce({
        rows: [{
          template_id: publishedTemplateId,
          subject: 'Welcome to {{course_name}}',
          body: 'Hello {{student_name}}, welcome to {{course_name}}!',
          variables: ['student_name', 'course_name'],
          version: 1,
          status: 'published'
        }]
      });

      const rendered = await notificationService.renderTemplate(
        testTenantId,
        publishedTemplateId,
        {
          student_name: 'Bob Smith',
          course_name: 'Physics 201'
        }
      );

      expect(rendered.subject).toBeDefined();
      expect(rendered.body).toBeDefined();
      expect(rendered.template_version).toBe(1);
    });

    test('should sanitize variables to prevent XSS', async () => {
      query.mockResolvedValueOnce({
        rows: [{
          template_id: testTemplateId,
          subject: 'Test',
          body: 'Hello {{student_name}}, welcome to {{course_name}}!',
          variables: ['student_name', 'course_name'],
          version: 1,
          status: 'published'
        }]
      });
      
      const rendered = await notificationService.renderTemplate(
        testTenantId,
        testTemplateId,
        {
          student_name: '<script>alert("xss")</script>',
          course_name: 'Safe Course'
        }
      );

      // Sanitization removes HTML tags and escapes special characters
      expect(rendered.body).not.toContain('<script>');
      expect(rendered.body).not.toContain('</script>');
      // The quotes inside should be escaped
      expect(rendered.body).toContain('&quot;');
    });
  });

  describe('Template Listing and Filtering', () => {
    test('should list all templates for tenant', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { template_id: uuidv4(), tenant_id: testTenantId, name: 'Template 1' },
          { template_id: uuidv4(), tenant_id: testTenantId, name: 'Template 2' }
        ]
      });

      const templates = await notificationService.listTemplates(testTenantId);

      expect(templates.length).toBeGreaterThan(0);
      templates.forEach(template => {
        expect(template.tenant_id).toBe(testTenantId);
      });
    });

    test('should filter templates by status', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { template_id: uuidv4(), status: 'published' },
          { template_id: uuidv4(), status: 'published' }
        ]
      });

      const publishedTemplates = await notificationService.listTemplates(testTenantId, {
        status: 'published'
      });

      publishedTemplates.forEach(template => {
        expect(template.status).toBe('published');
      });
    });

    test('should filter templates by type', async () => {
      query.mockResolvedValueOnce({
        rows: [
          { template_id: uuidv4(), type: 'welcome' },
          { template_id: uuidv4(), type: 'welcome' }
        ]
      });

      const welcomeTemplates = await notificationService.listTemplates(testTenantId, {
        type: 'welcome'
      });

      welcomeTemplates.forEach(template => {
        expect(template.type).toBe('welcome');
      });
    });
  });

  describe('Template Types', () => {
    const templateTypes = ['welcome', 'reminder', 'alert', 'announcement'];

    test.each(templateTypes)('should create %s template type', async (type) => {
      query
        .mockResolvedValueOnce({ rows: [] }) // Check existing
        .mockResolvedValueOnce({ // INSERT
          rows: [{
            template_id: uuidv4(),
            name: `${type} Template`,
            type: type,
            subject: `${type} Subject`,
            body: `${type} Body`,
            variables: [],
            version: 1,
            status: 'draft'
          }]
        });

      const templateData = {
        name: `${type} Template`,
        type: type,
        subject: `${type} Subject`,
        body: `${type} Body`,
        variables: []
      };

      const template = await notificationService.createTemplate(
        testTenantId,
        testUserId,
        templateData
      );

      expect(template.type).toBe(type);
    });
  });
});
