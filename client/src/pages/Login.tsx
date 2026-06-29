import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import {
  Box,
  Card,
  CardContent,
  TextField,
  Button,
  Typography,
  Tabs,
  Tab,
  Alert,
  CircularProgress,
  Chip,
  Paper
} from '@mui/material';
import { UserCheck, ShieldAlert } from 'lucide-react';

export const Login: React.FC = () => {
  const { login, register } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(false);

  // Form Fields
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');

  const handleTabChange = (_e: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (activeTab === 0) {
        // Login
        await login({ email, password });
      } else {
        // Register
        await register({ name, email, password, role: 'Participant' });
      }
      
      // Navigate to correct page based on role
      const storedUser = localStorage.getItem('zoom_mom_user');
      if (storedUser) {
        const u = JSON.parse(storedUser);
        if (u.role === 'Admin') navigate('/admin');
        else if (u.role === 'Meeting Organizer') navigate('/organizer');
        else navigate('/participant');
      }
    } catch (err: any) {
      setError(err.message || 'Authentication failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleQuickLogin = async (roleEmail: string) => {
    setError(null);
    setLoading(true);
    try {
      await login({ email: roleEmail, password: 'password' });
      
      const storedUser = localStorage.getItem('zoom_mom_user');
      if (storedUser) {
        const u = JSON.parse(storedUser);
        if (u.role === 'Admin') navigate('/admin');
        else if (u.role === 'Meeting Organizer') navigate('/organizer');
        else navigate('/participant');
      }
    } catch (err: any) {
      setError(err.message || 'Quick login failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'linear-gradient(135deg, #FFF5CB 0%, #FFFDF0 100%)',
        p: 2
      }}
    >
      <Box sx={{ maxWidth: 440, width: '100%' }}>
        {/* Title branding */}
        <Box sx={{ textAlign: 'center', mb: 3 }}>
          <Typography
            variant="h3"
            sx={{
              fontWeight: 800,
              color: '#7A1F1F',
              letterSpacing: -1,
              fontFamily: "'Cormorant Garamond', Georgia, serif"
            }}
          >
            MoM
          </Typography>
          <Typography 
            variant="caption" 
            sx={{ 
              color: '#8C4A2F', 
              fontWeight: 700, 
              letterSpacing: 1.5, 
              textTransform: 'uppercase',
              display: 'block',
              mt: -0.5
            }}
          >
            minutes of the meeting
          </Typography>
          <Typography variant="body2" sx={{ color: '#5A3A22', mt: 1, fontWeight: 500 }}>
            Enterprise Meeting Minutes & Roster Automation
          </Typography>
        </Box>

        {/* Auth card with luxury branding */}
        <Card
          sx={{
            bgcolor: '#FFFDF2',
            borderRadius: '20px',
            boxShadow: '0 10px 40px rgba(43, 33, 24, 0.08)',
            border: '1.5px solid rgba(216, 162, 94, 0.3)'
          }}
        >
          <CardContent sx={{ p: { xs: 3, sm: 4 } }}>
            <Tabs
              value={activeTab}
              onChange={handleTabChange}
              variant="fullWidth"
              sx={{ 
                borderBottom: 1, 
                borderColor: 'divider', 
                mb: 3,
                '& .MuiTab-root': { fontWeight: 700, textTransform: 'none' }
              }}
            >
              <Tab label="Sign In" />
              <Tab label="Register" />
            </Tabs>

            {error && (
              <Alert severity="error" sx={{ mb: 2, borderRadius: '8px' }}>
                {error}
              </Alert>
            )}

            <form onSubmit={handleSubmit}>
              {activeTab === 1 && (
                <TextField
                  fullWidth
                  label="Full Name"
                  variant="outlined"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  sx={{ mb: 2 }}
                />
              )}

              <TextField
                fullWidth
                label="Email Address"
                type="email"
                variant="outlined"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                sx={{ mb: 2 }}
              />

              <TextField
                fullWidth
                label="Password"
                type="password"
                variant="outlined"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                sx={{ mb: 3 }}
              />

              <Button
                fullWidth
                variant="contained"
                type="submit"
                size="large"
                disabled={loading}
                sx={{
                  py: 1.5,
                  borderRadius: '10px',
                  fontWeight: 700,
                  textTransform: 'none',
                  bgcolor: '#7A1F1F',
                  color: '#FFF5CB',
                  boxShadow: '0 4px 14px rgba(122, 31, 31, 0.25)',
                  '&:hover': {
                    bgcolor: '#8C4A2F',
                    color: 'white'
                  }
                }}
              >
                {loading ? <CircularProgress size={24} color="inherit" /> : activeTab === 0 ? 'Sign In' : 'Create Account'}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Quick login helper block */}
        <Paper
          elevation={0}
          sx={{
            mt: 3,
            p: 2.5,
            bgcolor: '#FFFDF2',
            borderRadius: '16px',
            border: '1px solid rgba(216, 162, 94, 0.2)',
            textAlign: 'center',
            boxShadow: '0 4px 20px rgba(43, 33, 24, 0.04)'
          }}
        >
          <Typography variant="caption" sx={{ display: 'block', mb: 2, fontWeight: 700, textTransform: 'uppercase', letterSpacing: 0.8, color: '#8C4A2F' }}>
            Quick Admin & User Test Shortcuts
          </Typography>
          <Box sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: 1 }}>
            <Chip
              icon={<ShieldAlert className="w-3.5 h-3.5 text-red-700" />}
              label="College Admin"
              onClick={() => handleQuickLogin('admin@college.edu')}
              sx={{ bgcolor: 'rgba(122, 31, 31, 0.05)', color: '#7A1F1F', fontWeight: 600, border: '1px solid rgba(122, 31, 31, 0.1)', '&:hover': { bgcolor: 'rgba(122, 31, 31, 0.1)' } }}
            />
            <Chip
              icon={<UserCheck className="w-3.5 h-3.5 text-green-700" />}
              label="Dr. Joyce (HOD)"
              onClick={() => handleQuickLogin('organizer@college.edu')}
              sx={{ bgcolor: 'rgba(122, 31, 31, 0.05)', color: '#7A1F1F', fontWeight: 600, border: '1px solid rgba(122, 31, 31, 0.1)', '&:hover': { bgcolor: 'rgba(122, 31, 31, 0.1)' } }}
            />

          </Box>
        </Paper>
      </Box>
    </Box>
  );
};
