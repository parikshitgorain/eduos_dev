/**
 * Tests for Notification Template Functionality
 * Task 5.5.2: Create versioned message templates
 */

const notificationService = require('./notificationService');
const { pool, query } = require('../config/database');

describe('Notification Template Service', () => {
  let testTenantId;
  let testUserId;
  let testTemplateId;

  beforeAll(async () => {
    // Create test tenant with unique subdomain
    const uniqueSubdomain = `test-templates-${Date.now()}`;
    const tenantResult = await query(
      `INSERT INTO tenants (tenant_id, name, subdomain, tier, status)
       VALUES (gen_random_uuid(), 'Test Tenant', $1, 'Business', 'active')
       RETURNING tenant_id`,
      [uniqueSubdomain]
    );
    testTenantId = tenantResult.rows[0].tenant_id;

    // Create test user
    const userResult = await query(
      `INSERT INTO users (user_id, tenant_id, email, first_name, last_name, status)
       VALUES (gen_random_uuid(), $1, 'test@example.com', 'Test', 'User', 'active')
       RETURNING user_id`,
      [testTenantId]
    );
    testUserId = userResult.rows[0].user_id;
  });

  afterAll(async () => {
    // Clean up test data in correct order (respecting foreign keys)
    await query('DELETE FROM template_approvals WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM notification_templates WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM users WHERE tenant_id = $1', [testTenantId]);
    await query('DELETE FROM tenants WHERE tenant_id = $1', [testTenantId]);
    await pool.end();
  });

  describe('Template Creation', () => {
    test('should create a new template', async () => {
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

      testTemplateId = template.template_id;
    });

    test('should create template with incremented version if name exists', async () => {
      // First, publish the existing template
      await notificationService.publishTemplate(testTenantId, testTemplateId);

      // Create new template with same name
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
      const versions = await notificationService.getTemplateVersions(
        testTenantId,
        'Welcome Email'
      );

      expect(versions.length).toBeGreaterThanOrEqual(2);
      expect(versions[0].version).toBeGreaterThan(versions[1].version);
    });

    test('should create new version when updating published template', async () => {
      // Get a published template
      const templates = await notificationService.listTemplates(testTenantId, {
        status: 'published'
      });
      const publishedTemplate = templates[0];

      // Update it
      const updates = {
        body: 'Updated body content'
      };

      const newVersion = await notificationService.updateTemplate(
        testTenantId,
        publishedTemplate.template_id,
        testUserId,
        updates
      );

      expect(newVersion.version).toBeGreaterThan(publishedTemplate.version);
      expect(newVersion.status).toBe('draft');
      expect(newVersion.parent_template_id).toBe(publishedTemplate.template_id);
    });
  });

  describe('Template Preview', () => {
    test('should preview template with sample data', async () => {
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

    beforeAll(async () => {
      // Create a draft template for approval testing
      const templateData = {
        name: 'Approval Test Template',
        type: 'reminder',
        subject: 'Test Subject',
        body: 'Test Body',
        variables: []
      };

      const template = await notificationService.createTemplate(
        testTenantId,
        testUserId,
        templateData
      );
      draftTemplateId = template.template_id;
    });

    test('should request approval for draft template', async () => {
      const template = await notificationService.requestApproval(
        testTenantId,
        draftTemplateId,
        testUserId
      );

      expect(template.status).toBe('pending_approval');
    });

    test('should not request approval for non-draft template', async () => {
      await expect(
        notificationService.requestApproval(testTenantId, draftTemplateId, testUserId)
      ).rejects.toThrow('Only draft templates can be submitted for approval');
    });

    test('should approve pending template', async () => {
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
      // Create another draft and request approval
      const templateData = {
        name: 'Rejection Test Template',
        type: 'alert',
        subject: 'Test',
        body: 'Test',
        variables: []
      };

      const newTemplate = await notificationService.createTemplate(
        testTenantId,
        testUserId,
        templateData
      );

      await notificationService.requestApproval(
        testTenantId,
        newTemplate.template_id,
        testUserId
      );

      const rejected = await notificationService.rejectTemplate(
        testTenantId,
        newTemplate.template_id,
        testUserId,
        'Needs improvement'
      );

      expect(rejected.status).toBe('draft');
    });
  });

  describe('Template Rendering', () => {
    test('should render published template with variables', async () => {
      // Get a published template
      const templates = await notificationService.listTemplates(testTenantId, {
        status: 'published'
      });
      const publishedTemplate = templates[0];

      const rendered = await notificationService.renderTemplate(
        testTenantId,
        publishedTemplate.template_id,
        {
          student_name: 'Bob Smith',
          course_name: 'Physics 201'
        }
      );

      expect(rendered.subject).toBeDefined();
      expect(rendered.body).toBeDefined();
      expect(rendered.template_version).toBe(publishedTemplate.version);
    });

    test('should sanitize variables to prevent XSS', async () => {
      // Ensure we have a published template with student_name variable
      // Use the testTemplateId from the first test which has student_name
      await notificationService.publishTemplate(testTenantId, testTemplateId);
      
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
      const templates = await notificationService.listTemplates(testTenantId);

      expect(templates.length).toBeGreaterThan(0);
      templates.forEach(template => {
        expect(template.tenant_id).toBe(testTenantId);
      });
    });

    test('should filter templates by status', async () => {
      const publishedTemplates = await notificationService.listTemplates(testTenantId, {
        status: 'published'
      });

      publishedTemplates.forEach(template => {
        expect(template.status).toBe('published');
      });
    });

    test('should filter templates by type', async () => {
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
