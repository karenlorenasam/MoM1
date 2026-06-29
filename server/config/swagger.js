const swaggerSpec = {
  openapi: '3.0.0',
  info: {
    title: 'MCC VEMS & MoM API Documentation',
    version: '1.0.0',
    description: 'Enterprise-grade Minutes of Meeting (MoM) automation system backend services API.',
  },
  servers: [
    {
      url: 'http://localhost:5001',
      description: 'Local Development Server',
    },
  ],
  components: {
    securitySchemes: {
      BearerAuth: {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
      },
    },
  },
  security: [
    {
      BearerAuth: [],
    },
  ],
  paths: {
    '/api/auth/register': {
      post: {
        summary: 'Register new user account',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  name: { type: 'string' },
                  email: { type: 'string' },
                  password: { type: 'string' },
                  role: { type: 'string', example: 'Participant' },
                },
                required: ['name', 'email', 'password'],
              },
            },
          },
        },
        responses: {
          201: { description: 'Registration successful' },
        },
      },
    },
    '/api/auth/login': {
      post: {
        summary: 'Log in to active user account',
        tags: ['Authentication'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  email: { type: 'string' },
                  password: { type: 'string' },
                },
                required: ['email', 'password'],
              },
            },
          },
        },
        responses: {
          200: { description: 'Login successful' },
        },
      },
    },
    '/api/auth/me': {
      get: {
        summary: 'Retrieve authenticated profile profile details',
        tags: ['Authentication'],
        responses: {
          200: { description: 'Profile details returned' },
        },
      },
    },
    '/api/meetings': {
      get: {
        summary: 'List meetings (with search, department, and status filters)',
        tags: ['Meetings'],
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'department_id', in: 'query', schema: { type: 'integer' } },
          { name: 'status', in: 'query', schema: { type: 'string' } },
        ],
        responses: {
          200: { description: 'List of meetings returned' },
        },
      },
      post: {
        summary: 'Schedule a new meeting',
        tags: ['Meetings'],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  department_id: { type: 'integer' },
                  date: { type: 'string', format: 'date' },
                  time: { type: 'string' },
                  venue: { type: 'string' },
                  agenda: { type: 'string' },
                },
                required: ['title', 'date', 'time', 'agenda'],
              },
            },
          },
        },
        responses: {
          201: { description: 'Meeting created' },
        },
      },
    },
    '/api/meetings/{id}': {
      get: {
        summary: 'Get meeting details by ID',
        tags: ['Meetings'],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Meeting details' },
        },
      },
      put: {
        summary: 'Update scheduled meeting details',
        tags: ['Meetings'],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  title: { type: 'string' },
                  agenda: { type: 'string' },
                  date: { type: 'string' },
                  time: { type: 'string' },
                  venue: { type: 'string' },
                  status: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'Meeting updated' },
        },
      },
      delete: {
        summary: 'Delete a scheduled meeting',
        tags: ['Meetings'],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Meeting deleted' },
        },
      },
    },
    '/api/mom/{meetingId}': {
      get: {
        summary: 'Get Minutes of Meeting by Meeting ID',
        tags: ['Minutes of Meeting (MoM)'],
        parameters: [{ name: 'meetingId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'MoM details' },
        },
      },
      put: {
        summary: 'Update minutes of meeting draft or signatures',
        tags: ['Minutes of Meeting (MoM)'],
        parameters: [{ name: 'meetingId', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  summary: { type: 'string' },
                  agenda_discussion: { type: 'array', items: { type: 'object' } },
                  decisions: { type: 'array', items: { type: 'string' } },
                  status: { type: 'string' },
                  faculty_signature: { type: 'string' },
                  hod_signature: { type: 'string' },
                  principal_signature: { type: 'string' },
                },
              },
            },
          },
        },
        responses: {
          200: { description: 'MoM updated' },
        },
      },
    },
    '/api/mom/{meetingId}/generate': {
      post: {
        summary: 'Generate MoM using AI model',
        tags: ['Minutes of Meeting (MoM)'],
        parameters: [{ name: 'meetingId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'MoM generated successfully' },
        },
      },
    },
    '/api/export/{meetingId}/pdf': {
      get: {
        summary: 'Export MoM to PDF file',
        tags: ['Document Exports'],
        parameters: [{ name: 'meetingId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'PDF file binary stream' },
        },
      },
    },
    '/api/export/{meetingId}/docx': {
      get: {
        summary: 'Export MoM to DOCX Word file',
        tags: ['Document Exports'],
        parameters: [{ name: 'meetingId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'DOCX file binary stream' },
        },
      },
    },
    '/api/export/department/{deptId}/excel': {
      get: {
        summary: 'Export department metrics to Excel (CSV)',
        tags: ['Document Exports'],
        parameters: [{ name: 'deptId', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'CSV file download' },
        },
      },
    },
    '/api/admin/stats': {
      get: {
        summary: 'Get telemetry metrics and counts',
        tags: ['Admin Utilities'],
        responses: {
          200: { description: 'System statistics' },
        },
      },
    },
    '/api/admin/logs': {
      get: {
        summary: 'Get global system audit logs',
        tags: ['Admin Utilities'],
        responses: {
          200: { description: 'Audit logs collection' },
        },
      },
    },
  },
};

module.exports = { swaggerSpec };
