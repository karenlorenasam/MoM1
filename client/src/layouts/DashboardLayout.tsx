import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useAppTheme } from '../context/ThemeContext';
import { api, Meeting } from '../services/api';
import {
  Box,
  CssBaseline,
  Divider,
  Drawer,
  IconButton,
  List,
  ListItem,
  ListItemButton,
  ListItemIcon,
  ListItemText,
  Typography,
  Button,
  Avatar,
  MenuItem,
  Tooltip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
  Collapse
} from '@mui/material';
import {
  Menu as MenuIcon,
  LayoutDashboard,
  Calendar,
  Layers,
  FileCode2,
  Users,
  Settings as SettingsIcon,
  LogOut,
  Bell,
  Plus,
  Key,
  ChevronDown,
  ChevronUp,
  FileText,
  Trash2
} from 'lucide-react';

const drawerWidth = 280;

interface DashboardLayoutProps {
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({ children }) => {
  const { user, logout } = useAuth();
  const { darkMode } = useAppTheme();
  const navigate = useNavigate();
  const location = useLocation();
  
  // Layout states
  const [mobileOpen, setMobileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  
  // Meeting History State
  const [historyMeetings, setHistoryMeetings] = useState<Meeting[]>([]);

  // Invite Team Modal State
  const [teamOpen, setTeamOpen] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamEmail, setTeamEmail] = useState('');
  const [teamPassword, setTeamPassword] = useState('password');
  const [teamRole, setTeamRole] = useState<'Meeting Organizer' | 'Participant' | 'Admin'>('Participant');
  const [teamDeptId, setTeamDeptId] = useState('');
  const [teamError, setTeamError] = useState<string | null>(null);
  const [teamLoading, setTeamLoading] = useState(false);

  // Change Password Modal State
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);
  const [passwordLoading, setPasswordLoading] = useState(false);

  // API Keys Modal State
  const [keysOpen, setKeysOpen] = useState(false);
  const [localNvidiaKey, setLocalNvidiaKey] = useState('');
  const [localOpenaiKey, setLocalOpenaiKey] = useState('');

  useEffect(() => {
    if (keysOpen) {
      setLocalNvidiaKey(localStorage.getItem('nvidia_api_key') || '');
      setLocalOpenaiKey(localStorage.getItem('openai_api_key') || '');
    }
  }, [keysOpen]);

  useEffect(() => {
    if (user && user.role !== 'Admin') {
      localStorage.removeItem('nvidia_api_key');
      localStorage.removeItem('openai_api_key');
    }
  }, [user]);

  const handleSaveKeys = (e: React.FormEvent) => {
    e.preventDefault();
    localStorage.setItem('nvidia_api_key', localNvidiaKey.trim());
    localStorage.setItem('openai_api_key', localOpenaiKey.trim());
    alert('API keys saved successfully!');
    setKeysOpen(false);
  };

  // Load meeting history from API
  const loadHistory = async () => {
    try {
      const list = await api.meetings.list();
      // Filter only completed meetings (previously generated minutes of the meeting)
      const completedList = list.filter(m => m.status === 'Completed');
      // Sort by date/time desc (already sorted by API, slice latest 20)
      setHistoryMeetings(completedList.slice(0, 20));
    } catch (e) {
      console.error('Failed to load meeting history in sidebar', e);
    }
  };

  const handleDeleteMeetingClick = async (meetingId: number, meetingTitle: string) => {
    if (window.confirm(`Are you sure you want to permanently delete the meeting "${meetingTitle}" and all of its records?`)) {
      try {
        await api.meetings.delete(meetingId);
        loadHistory();
        window.dispatchEvent(new CustomEvent('meetingUpdated'));
      } catch (err: any) {
        alert('Failed to delete meeting: ' + (err.message || 'Unknown error'));
      }
    }
  };

  useEffect(() => {
    loadHistory();
    const handleUpdate = () => {
      loadHistory();
    };
    window.addEventListener('meetingUpdated', handleUpdate);
    const interval = setInterval(loadHistory, 15000);
    return () => {
      window.removeEventListener('meetingUpdated', handleUpdate);
      clearInterval(interval);
    };
  }, []);

  // Group history meetings by date buckets for ChatGPT style presentation
  const groupedMeetings = React.useMemo(() => {
    const groups: { [key: string]: Meeting[] } = {
      'Today': [],
      'Yesterday': [],
      'Previous 7 Days': [],
      'Previous 30 Days': [],
      'Older': []
    };

    const parseLocalDate = (dateStr: string) => {
      const parts = dateStr.split('-');
      if (parts.length === 3) {
        return new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      }
      return new Date(dateStr);
    };

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTime = today.getTime();

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);
    const yesterdayTime = yesterday.getTime();

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    sevenDaysAgo.setHours(0, 0, 0, 0);
    const sevenDaysAgoTime = sevenDaysAgo.getTime();

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    thirtyDaysAgo.setHours(0, 0, 0, 0);
    const thirtyDaysAgoTime = thirtyDaysAgo.getTime();

    historyMeetings.forEach(m => {
      const mDate = parseLocalDate(m.date);
      mDate.setHours(0, 0, 0, 0);
      const mTime = mDate.getTime();

      if (mTime === todayTime) {
        groups['Today'].push(m);
      } else if (mTime === yesterdayTime) {
        groups['Yesterday'].push(m);
      } else if (mTime >= sevenDaysAgoTime) {
        groups['Previous 7 Days'].push(m);
      } else if (mTime >= thirtyDaysAgoTime) {
        groups['Previous 30 Days'].push(m);
      } else {
        groups['Older'].push(m);
      }
    });

    return [
      { label: 'Today', meetings: groups['Today'] },
      { label: 'Yesterday', meetings: groups['Yesterday'] },
      { label: 'Previous 7 Days', meetings: groups['Previous 7 Days'] },
      { label: 'Previous 30 Days', meetings: groups['Previous 30 Days'] },
      { label: 'Older', meetings: groups['Older'] }
    ].filter(g => g.meetings.length > 0);
  }, [historyMeetings]);

  const handleDrawerToggle = () => {
    setMobileOpen(!mobileOpen);
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Create Team Member submit handler
  const handleInviteTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setTeamError(null);
    setTeamLoading(true);
    try {
      await api.admin.createUser({
        name: teamName,
        email: teamEmail,
        password: teamPassword,
        role: teamRole,
        department_id: teamDeptId ? parseInt(teamDeptId) : undefined
      });
      setTeamOpen(false);
      setTeamName('');
      setTeamEmail('');
      setTeamPassword('password');
      alert(`Team member ${teamName} successfully invited!`);
    } catch (err: any) {
      setTeamError(err.message || 'Failed to create team member.');
    } finally {
      setTeamLoading(false);
    }
  };

  // Change Password submit handler
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setPasswordLoading(true);
    try {
      await api.auth.changePassword({ oldPassword, newPassword });
      setPasswordSuccess('Password successfully updated!');
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setPasswordOpen(false);
        setPasswordSuccess(null);
      }, 1500);
    } catch (err: any) {
      setPasswordError(err.message || 'Failed to update password.');
    } finally {
      setPasswordLoading(false);
    }
  };

  const menuItems = [
    {
      text: 'Executive Boardroom',
      icon: <Calendar className="w-4 h-4" />,
      path: '/organizer',
      roles: ['Meeting Organizer', 'Admin']
    },
    {
      text: 'My Actions & Tasks',
      icon: <LayoutDashboard className="w-4 h-4" />,
      path: '/participant',
      roles: ['Participant', 'Meeting Organizer', 'Admin']
    },
    {
      text: 'System Templates',
      icon: <Layers className="w-4 h-4" />,
      path: '/templates',
      roles: ['Meeting Organizer', 'Admin']
    },
    {
      text: 'Admin Console',
      icon: <Users className="w-4 h-4" />,
      path: '/admin',
      roles: ['Admin']
    },
    {
      text: 'API Docs (Swagger)',
      icon: <FileCode2 className="w-4 h-4" />,
      path: '/docs',
      roles: ['Admin']
    }
  ];

  // Render the Sidebar Drawer (Cream theme in light mode, Maroon theme in dark mode)
  const drawer = (
    <Box 
      sx={{ 
        height: '100%', 
        display: 'flex', 
        flexDirection: 'column', 
        bgcolor: darkMode ? '#4A1212' : '#FFF5CB', // Global Cream/Beige in light, Dark Maroon in dark mode
        color: darkMode ? '#FFF5CB' : '#5A3A22', // Cream text vs Dark Brown
        overflow: 'hidden'
      }}
    >
      {/* 1. Circle MoM Branding from Drawing */}
      <Box 
        onClick={() => {
          navigate('/organizer');
          setMobileOpen(false);
        }}
        sx={{ 
          pt: 4, 
          pb: 3, 
          display: 'flex', 
          flexDirection: 'column', 
          alignItems: 'center', 
          borderBottom: darkMode ? '1px solid rgba(255, 245, 203, 0.15)' : '1px solid rgba(90, 58, 34, 0.15)',
          cursor: 'pointer',
          '&:hover .logo-circle': {
            transform: 'scale(1.05)',
            boxShadow: darkMode ? '0 6px 20px rgba(0, 0, 0, 0.4)' : '0 6px 20px rgba(90, 58, 34, 0.12)'
          },
          transition: 'all 0.3s'
        }}
      >
        <Box 
          className="logo-circle"
          sx={{ 
            width: 100, 
            height: 100, 
            borderRadius: '50%', 
            border: '2px solid #8C4A2F', // Terracotta Accent
            display: 'flex', 
            flexDirection: 'column',
            alignItems: 'center', 
            justifyContent: 'center',
            p: 1.5,
            boxShadow: darkMode ? '0 4px 15px rgba(0, 0, 0, 0.3)' : '0 4px 15px rgba(90, 58, 34, 0.08)',
            background: darkMode ? '#2E0A0A' : '#FFFDF2', // Dark background vs. Light Paper Cream
            transition: 'all 0.3s'
          }}
        >
          <Typography 
            sx={{ 
              fontFamily: "'Cormorant Garamond', Georgia, serif", 
              fontSize: '2.1rem', 
              fontWeight: 800, 
              color: darkMode ? '#FFFDF2' : '#7A1F1F', // Cream in dark mode, Brick Red in light mode
              lineHeight: 0.9,
              mb: 0.2
            }}
          >
            MoM
          </Typography>
          <Typography 
            sx={{ 
              fontSize: '0.5rem', 
              color: '#8C4A2F', 
              textTransform: 'uppercase', 
              letterSpacing: 1.2,
              textAlign: 'center',
              lineHeight: 1.1,
              fontWeight: 700,
              fontFamily: "'Plus Jakarta Sans', sans-serif"
            }}
          >
            minutes of<br/>the meeting
          </Typography>
        </Box>
      </Box>

      {/* 2. History Section from Drawing */}
      <Box 
        sx={{ 
          px: 2.5, 
          pt: 3, 
          flexGrow: 1, 
          overflowY: 'auto',
          // Premium sleek custom scrollbar
          '&::-webkit-scrollbar': {
            width: '4px',
          },
          '&::-webkit-scrollbar-track': {
            background: 'transparent',
          },
          '&::-webkit-scrollbar-thumb': {
            background: darkMode ? 'rgba(255, 245, 203, 0.15)' : 'rgba(90, 58, 34, 0.12)',
            borderRadius: '10px',
          },
          '&::-webkit-scrollbar-thumb:hover': {
            background: darkMode ? 'rgba(255, 245, 203, 0.3)' : 'rgba(90, 58, 34, 0.25)',
          }
        }}
      >
        <Typography 
          sx={{ 
            fontFamily: "'Cormorant Garamond', Georgia, serif", 
            fontSize: '1.25rem', 
            fontStyle: 'italic', 
            color: '#8C4A2F',
            mb: 1.5,
            borderBottom: darkMode ? '1px solid rgba(255, 245, 203, 0.1)' : '1px solid rgba(90, 58, 34, 0.1)',
            pb: 0.5,
            letterSpacing: 0.5
          }}
        >
          History
        </Typography>
        
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          {groupedMeetings.map((group) => {
            return (
              <Box key={group.label}>
                {/* ChatGPT style group label */}
                <Typography 
                  sx={{ 
                    fontSize: '0.68rem', 
                    fontWeight: 700, 
                    textTransform: 'uppercase', 
                    color: darkMode ? '#D8A25E' : '#8C4A2F', 
                    opacity: 0.8,
                    mb: 1, 
                    pl: 0.5,
                    letterSpacing: 1.1,
                    fontFamily: "'Plus Jakarta Sans', sans-serif"
                  }}
                >
                  {group.label}
                </Typography>

                <List sx={{ p: 0 }}>
                  {group.meetings.map((m) => {
                    const queryParams = new URLSearchParams(location.search);
                    const isActive = queryParams.get('meetingId') === String(m.id);
                    
                    return (
                      <ListItem 
                        key={m.id} 
                        disablePadding 
                        sx={{ 
                          mb: 0.5,
                          position: 'relative',
                          '&:hover .delete-history-btn': {
                            opacity: 1
                          }
                        }}
                        secondaryAction={
                          <IconButton
                            className="delete-history-btn"
                            edge="end"
                            aria-label="delete"
                            size="small"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteMeetingClick(m.id, m.title);
                            }}
                            sx={{
                              opacity: 0,
                              transition: 'opacity 0.2s',
                              color: '#7A1F1F',
                              mr: 0.5,
                              p: '2px',
                              '&:hover': {
                                bgcolor: 'rgba(122, 31, 31, 0.08)'
                              }
                            }}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </IconButton>
                        }
                      >
                        <ListItemButton
                          onClick={() => {
                            navigate(`/organizer?meetingId=${m.id}`);
                            setMobileOpen(false);
                          }}
                          sx={{
                            borderRadius: '8px',
                            py: 0.75,
                            pl: 1.25,
                            pr: 4, // padding-right to avoid delete button overlay
                            bgcolor: isActive 
                              ? (darkMode ? 'rgba(216, 162, 94, 0.18)' : 'rgba(140, 74, 47, 0.08)')
                              : 'transparent',
                            border: '1px solid',
                            borderColor: isActive
                              ? (darkMode ? 'rgba(216, 162, 94, 0.35)' : 'rgba(140, 74, 47, 0.15)')
                              : 'transparent',
                            '&:hover': {
                              bgcolor: 'rgba(216, 162, 94, 0.15)', // Soft Gold hover
                              borderColor: 'rgba(216, 162, 94, 0.25)',
                            },
                            transition: 'all 0.2s',
                            display: 'flex',
                            gap: 1.5,
                            alignItems: 'center',
                            minWidth: 0
                          }}
                        >
                          <FileText 
                            className={`w-4 h-4 flex-shrink-0 ${
                              isActive 
                                ? (darkMode ? 'text-[#D8A25E]' : 'text-[#8C4A2F]') 
                                : (darkMode ? 'text-[#FFF5CB] opacity-60' : 'text-[#5A3A22] opacity-60')
                            }`} 
                          />
                          <ListItemText 
                            sx={{ m: 0, minWidth: 0 }}
                            primary={
                              <Typography 
                                noWrap 
                                sx={{ 
                                  fontSize: '0.82rem', 
                                  fontWeight: isActive ? 700 : 500, 
                                  color: isActive 
                                    ? (darkMode ? '#D8A25E' : '#8C4A2F')
                                    : (darkMode ? '#FFF5CB' : '#5A3A22'),
                                }}
                              >
                                {m.title}
                              </Typography>
                            }
                            secondary={
                              <Typography 
                                noWrap 
                                sx={{ 
                                  fontSize: '0.65rem', 
                                  color: darkMode ? '#FFF5CB' : '#8C4A2F', 
                                  opacity: isActive ? 0.95 : 0.65,
                                  mt: 0.2
                                }}
                              >
                                {m.time} &middot; {m.venue || 'Zoom'}
                              </Typography>
                            }
                          />
                        </ListItemButton>
                      </ListItem>
                    );
                  })}
                </List>
              </Box>
            );
          })}

          {/* Render single empty slot fallback if history is completely empty */}
          {groupedMeetings.length === 0 && (
            <Box 
              sx={{ 
                py: 4, 
                px: 2, 
                textAlign: 'center', 
                border: darkMode ? '1px dashed rgba(255, 245, 203, 0.15)' : '1px dashed rgba(90, 58, 34, 0.15)', 
                borderRadius: '8px',
                opacity: 0.35,
                my: 1
              }}
            >
              <Typography sx={{ fontSize: '0.75rem', color: darkMode ? '#FFF5CB' : '#5A3A22', fontStyle: 'italic' }}>
                No completed MoMs
              </Typography>
            </Box>
          )}
        </Box>
      </Box>

      {/* 3. Bottom Menu Sections: + team, + templates, settings */}
      <Box sx={{ p: 2, borderTop: darkMode ? '1px solid rgba(255, 245, 203, 0.15)' : '1px solid rgba(90, 58, 34, 0.15)', bgcolor: darkMode ? 'rgba(46, 10, 10, 0.4)' : 'rgba(90, 58, 34, 0.02)' }}>
        <List sx={{ p: 0 }}>
          {/* Quick navigations for layouts */}
          {menuItems
            .filter(item => item.roles.includes(user?.role || ''))
            .map((item) => {
              const isActive = location.pathname === item.path;
              return (
                <ListItem key={item.text} disablePadding sx={{ mb: 0.5 }}>
                  <ListItemButton
                    onClick={() => {
                      navigate(item.path);
                      setMobileOpen(false);
                    }}
                    sx={{
                      borderRadius: '8px',
                      bgcolor: isActive ? '#8C4A2F' : 'transparent',
                      color: isActive ? '#FFF5CB' : (darkMode ? '#FFF5CB' : '#5A3A22'),
                      py: 0.75,
                      '&:hover': {
                        bgcolor: isActive ? '#8C4A2F' : 'rgba(216, 162, 94, 0.1)',
                      }
                    }}
                  >
                    <ListItemIcon sx={{ color: isActive ? '#FFF5CB' : (darkMode ? '#FFF5CB' : '#5A3A22'), minWidth: 32 }}>
                      {item.icon}
                    </ListItemIcon>
                    <ListItemText primary={<Typography sx={{ fontSize: '0.85rem', fontWeight: isActive ? 600 : 500 }}>{item.text}</Typography>} />
                  </ListItemButton>
                </ListItem>
              );
            })}

          <Divider sx={{ my: 1, borderColor: darkMode ? 'rgba(255, 245, 203, 0.1)' : 'rgba(90, 58, 34, 0.1)' }} />

          {/* + team Button */}
          <ListItem disablePadding sx={{ mb: 0.5 }}>
            <ListItemButton
              onClick={() => setTeamOpen(true)}
              sx={{
                borderRadius: '8px',
                color: darkMode ? '#FFF5CB' : '#5A3A22',
                py: 0.75,
                '&:hover': { bgcolor: 'rgba(216, 162, 94, 0.1)' }
              }}
            >
              <ListItemIcon sx={{ color: darkMode ? '#FFF5CB' : '#5A3A22', minWidth: 32 }}>
                <Plus className="w-4 h-4" />
              </ListItemIcon>
              <ListItemText primary={<Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>+ Team</Typography>} />
            </ListItemButton>
          </ListItem>

          {/* settings Dropdown Drawer */}
          <ListItem disablePadding sx={{ mb: 0.5 }}>
            <ListItemButton
              onClick={() => setSettingsOpen(!settingsOpen)}
              sx={{
                borderRadius: '8px',
                color: darkMode ? '#FFF5CB' : '#5A3A22',
                py: 0.75,
                '&:hover': { bgcolor: 'rgba(216, 162, 94, 0.1)' }
              }}
            >
              <ListItemIcon sx={{ color: darkMode ? '#FFF5CB' : '#5A3A22', minWidth: 32 }}>
                <SettingsIcon className="w-4 h-4" />
              </ListItemIcon>
              <ListItemText primary={<Typography sx={{ fontSize: '0.85rem', fontWeight: 500 }}>Settings</Typography>} />
              {settingsOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </ListItemButton>
          </ListItem>

          {/* Nested settings items from drawing */}
          <Collapse in={settingsOpen} timeout="auto" unmountOnExit>
            <List component="div" disablePadding sx={{ pl: 4, mt: 0.5, mb: 1 }}>
              <ListItemButton
                onClick={() => setPasswordOpen(true)}
                sx={{
                  borderRadius: '6px',
                  py: 0.5,
                  '&:hover': { bgcolor: 'rgba(216, 162, 94, 0.08)' }
                }}
              >
                <ListItemIcon sx={{ color: darkMode ? '#FFF5CB' : '#5A3A22', minWidth: 24 }}>
                  <Key className="w-3.5 h-3.5" />
                </ListItemIcon>
                <ListItemText primary={<Typography sx={{ fontSize: '0.8rem', color: darkMode ? '#FFF5CB' : '#5A3A22' }}>change password</Typography>} />
              </ListItemButton>

              {user?.role === 'Admin' && (
                <ListItemButton
                  onClick={() => setKeysOpen(true)}
                  sx={{
                    borderRadius: '6px',
                    py: 0.5,
                    '&:hover': { bgcolor: 'rgba(216, 162, 94, 0.08)' }
                  }}
                >
                  <ListItemIcon sx={{ color: darkMode ? '#FFF5CB' : '#5A3A22', minWidth: 24 }}>
                    <Key className="w-3.5 h-3.5" />
                  </ListItemIcon>
                  <ListItemText primary={<Typography sx={{ fontSize: '0.8rem', color: darkMode ? '#FFF5CB' : '#5A3A22' }}>AI API Keys</Typography>} />
                </ListItemButton>
              )}

              <ListItemButton
                onClick={handleLogout}
                sx={{
                  borderRadius: '6px',
                  py: 0.5,
                  color: '#8C4A2F',
                  '&:hover': { bgcolor: 'rgba(140, 74, 47, 0.08)' }
                }}
              >
                <ListItemIcon sx={{ color: '#8C4A2F', minWidth: 24 }}>
                  <LogOut className="w-3.5 h-3.5" />
                </ListItemIcon>
                <ListItemText primary={<Typography sx={{ fontSize: '0.8rem', fontWeight: 600 }}>sign out</Typography>} />
              </ListItemButton>
            </List>
          </Collapse>
        </List>

        <Divider sx={{ my: 1.5, borderColor: darkMode ? 'rgba(255, 245, 203, 0.1)' : 'rgba(90, 58, 34, 0.1)' }} />

        {/* User profile & dynamic actions footer */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0, flexGrow: 1 }}>
            <Avatar sx={{ bgcolor: '#8C4A2F', width: 32, height: 32, fontSize: '0.8rem', fontWeight: 600, color: 'white' }}>
              {user?.name?.charAt(0) || 'U'}
            </Avatar>
            <Box sx={{ minWidth: 0, display: 'block', textAlign: 'left' }}>
              <Typography variant="body2" noWrap sx={{ fontWeight: 600, fontSize: '0.8rem', color: darkMode ? '#FFF5CB' : '#5A3A22' }}>
                {user?.name}
              </Typography>
              <Typography variant="caption" noWrap sx={{ color: darkMode ? '#D8A25E' : '#8C4A2F', display: 'block', fontSize: '0.6rem', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                {user?.role}
              </Typography>
            </Box>
          </Box>
          
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
            <Tooltip title="Notifications">
              <IconButton 
                size="small"
                sx={{ 
                  color: darkMode ? '#FFF5CB' : '#5A3A22', 
                  border: '1px solid', 
                  borderColor: darkMode ? 'rgba(255, 245, 203, 0.15)' : 'rgba(90, 58, 34, 0.15)', 
                  p: 0.5 
                }}
              >
                <Bell className="w-3.5 h-3.5 text-gray-500" />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>
      </Box>
    </Box>
  );

  return (
    <Box sx={{
      display: 'flex',
      height: location.pathname.startsWith('/mom/') ? '100vh' : 'auto',
      minHeight: '100vh',
      maxHeight: location.pathname.startsWith('/mom/') ? '100vh' : 'none',
      overflow: location.pathname.startsWith('/mom/') ? 'hidden' : 'auto',
      bgcolor: 'background.default'
    }}>
      <CssBaseline />
      
      {/* Floating Mobile menu trigger button */}
      <IconButton
        color="inherit"
        onClick={handleDrawerToggle}
        sx={{
          display: { xs: 'flex', sm: 'none' },
          position: 'fixed',
          top: 16,
          left: 16,
          zIndex: 1100,
          bgcolor: darkMode ? 'rgba(74, 18, 18, 0.8)' : 'rgba(255, 245, 203, 0.8)',
          color: darkMode ? '#FFF5CB' : '#5A3A22',
          border: '1px solid',
          borderColor: darkMode ? 'rgba(255, 245, 203, 0.2)' : 'rgba(90, 58, 34, 0.2)',
          backdropFilter: 'blur(4px)',
          '&:hover': {
            bgcolor: darkMode ? 'rgba(74, 18, 18, 0.95)' : 'rgba(255, 245, 203, 0.95)',
          }
        }}
      >
        <MenuIcon className="w-5 h-5" />
      </IconButton>

      {/* Drawer Sidebar */}
      <Box
        component="nav"
        sx={{ width: { sm: drawerWidth }, flexShrink: { sm: 0 } }}
      >
        {/* Mobile Drawer */}
        <Drawer
          variant="temporary"
          open={mobileOpen}
          onClose={handleDrawerToggle}
          ModalProps={{
            keepMounted: true,
          }}
          sx={{
            display: { xs: 'block', sm: 'none' },
            '& .MuiDrawer-paper': { 
              boxSizing: 'border-box', 
              width: drawerWidth, 
              borderRight: 'none',
              bgcolor: darkMode ? '#4A1212' : '#FFF5CB'
            },
          }}
        >
          {drawer}
        </Drawer>
        {/* Desktop Drawer */}
        <Drawer
          variant="permanent"
          sx={{
            display: { xs: 'none', sm: 'block' },
            '& .MuiDrawer-paper': { 
              boxSizing: 'border-box', 
              width: drawerWidth, 
              borderRight: darkMode ? '1px solid rgba(255, 245, 203, 0.15)' : '1px solid rgba(216, 162, 94, 0.15)',
              bgcolor: darkMode ? '#4A1212' : '#FFF5CB'
            },
          }}
          open
        >
          {drawer}
        </Drawer>
      </Box>

      {/* Page Body Context Content */}
      <Box
        component="main"
        sx={{
          flexGrow: 1,
          p: location.pathname.startsWith('/mom/') ? 0 : { xs: 2.5, sm: 4 },
          width: { sm: `calc(100% - ${drawerWidth}px)` },
          mt: 0,
          height: location.pathname.startsWith('/mom/') ? '100vh' : 'auto',
          minHeight: location.pathname.startsWith('/mom/') ? '100vh' : '100vh',
          maxHeight: location.pathname.startsWith('/mom/') ? '100vh' : 'none',
          display: 'flex',
          flexDirection: 'column',
          bgcolor: 'background.default',
          transition: 'all 0.3s',
          overflow: location.pathname.startsWith('/mom/') ? 'hidden' : 'auto',
        }}
      >
        {children}
      </Box>

      {/* Modals & Dialogs */}

      {/* 1. Invite/Add Team Dialog (+ team in sidebar) */}
      <Dialog open={teamOpen} onClose={() => setTeamOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 }}>Invite Team Member</DialogTitle>
        <form onSubmit={handleInviteTeam}>
          <DialogContent sx={{ pt: 1 }}>
            {teamError && <Alert severity="error" sx={{ mb: 2 }}>{teamError}</Alert>}
            
            <TextField
              fullWidth
              label="Full Name"
              value={teamName}
              onChange={(e) => setTeamName(e.target.value)}
              required
              sx={{ mb: 2 }}
            />
            <TextField
              fullWidth
              label="Email Address"
              type="email"
              value={teamEmail}
              onChange={(e) => setTeamEmail(e.target.value)}
              required
              sx={{ mb: 2 }}
            />
            <TextField
              fullWidth
              label="Default Password"
              type="password"
              value={teamPassword}
              onChange={(e) => setTeamPassword(e.target.value)}
              required
              sx={{ mb: 2 }}
            />
            <TextField
              fullWidth
              select
              label="Role"
              value={teamRole}
              onChange={(e: any) => setTeamRole(e.target.value)}
              required
              sx={{ mb: 2 }}
            >
              <MenuItem value="Participant">Participant (Faculty / Member)</MenuItem>
              <MenuItem value="Meeting Organizer">Meeting Organizer (HOD / Board Chair)</MenuItem>
              <MenuItem value="Admin">Admin</MenuItem>
            </TextField>
            <TextField
              fullWidth
              select
              label="Department"
              value={teamDeptId}
              onChange={(e) => setTeamDeptId(e.target.value)}
              helperText="Optional department alignment"
            >
              <MenuItem value="">General/None</MenuItem>
              <MenuItem value="1">Administration</MenuItem>
              <MenuItem value="2">Computer Science</MenuItem>
              <MenuItem value="3">Human Resources</MenuItem>
            </TextField>
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            <Button onClick={() => setTeamOpen(false)} color="inherit">Cancel</Button>
            <Button type="submit" variant="contained" disabled={teamLoading}>
              {teamLoading ? <CircularProgress size={24} /> : 'Invite Member'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* 2. Change Password Dialog (settings -> change password) */}
      <Dialog open={passwordOpen} onClose={() => setPasswordOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 }}>Change Password</DialogTitle>
        <form onSubmit={handleChangePassword}>
          <DialogContent sx={{ pt: 1 }}>
            {passwordError && <Alert severity="error" sx={{ mb: 2 }}>{passwordError}</Alert>}
            {passwordSuccess && <Alert severity="success" sx={{ mb: 2 }}>{passwordSuccess}</Alert>}

            <TextField
              fullWidth
              label="Old Password"
              type="password"
              value={oldPassword}
              onChange={(e) => setOldPassword(e.target.value)}
              required
              sx={{ mb: 2 }}
            />
            <TextField
              fullWidth
              label="New Password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              required
              sx={{ mb: 2 }}
            />
            <TextField
              fullWidth
              label="Confirm New Password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              sx={{ mb: 1 }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 3 }}>
            <Button onClick={() => setPasswordOpen(false)} color="inherit">Cancel</Button>
            <Button type="submit" variant="contained" disabled={passwordLoading}>
              {passwordLoading ? <CircularProgress size={24} /> : 'Update Password'}
            </Button>
          </DialogActions>
        </form>
      </Dialog>

      {/* 3. API Keys Dialog (settings -> AI API Keys) */}
      {user?.role === 'Admin' && (
        <Dialog open={keysOpen} onClose={() => setKeysOpen(false)} maxWidth="xs" fullWidth>
          <DialogTitle sx={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontWeight: 700 }}>AI API Keys Configuration</DialogTitle>
          <form onSubmit={handleSaveKeys}>
            <DialogContent sx={{ pt: 1 }}>
              <Typography variant="body2" sx={{ mb: 2, color: 'text.secondary' }}>
                These keys are stored locally in your browser's localStorage and are sent to the backend to authenticate your audio transcription and summaries.
              </Typography>

              <TextField
                fullWidth
                label="NVIDIA API Key"
                placeholder="nvapi-..."
                value={localNvidiaKey}
                onChange={(e) => setLocalNvidiaKey(e.target.value)}
                sx={{ mb: 3 }}
                helperText="Required for NVIDIA Parakeet Speech-to-Text"
              />

              <TextField
                fullWidth
                label="OpenAI API Key (Optional)"
                placeholder="sk-..."
                value={localOpenaiKey}
                onChange={(e) => setLocalOpenaiKey(e.target.value)}
                sx={{ mb: 1 }}
                helperText="Fallback key for GPT-based speaker diarization"
              />
            </DialogContent>
            <DialogActions sx={{ px: 3, pb: 3 }}>
              <Button onClick={() => setKeysOpen(false)} color="inherit">Cancel</Button>
              <Button type="submit" variant="contained">
                Save Keys
              </Button>
            </DialogActions>
          </form>
        </Dialog>
      )}
    </Box>
  );
};
