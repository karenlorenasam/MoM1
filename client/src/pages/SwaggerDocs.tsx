import React from 'react';
import { Card, CardContent, Typography, Box } from '@mui/material';

export const SwaggerDocs: React.FC = () => {
  return (
    <Box sx={{ flexGrow: 1, height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column' }}>
      <Box sx={{ mb: 2 }}>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>API Documentation</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Interactive OpenAPI 3.0 Sandbox showing all backend endpoints, schemas, and parameter validations.
        </Typography>
      </Box>

      <Card sx={{ flexGrow: 1, borderRadius: '12px', overflow: 'hidden' }}>
        <CardContent sx={{ p: 0, height: '100%' }}>
          <iframe
            src="http://localhost:5001/api/docs"
            title="Swagger API Sandbox"
            width="100%"
            height="100%"
            style={{ border: 'none', minHeight: '600px' }}
          />
        </CardContent>
      </Card>
    </Box>
  );
};
