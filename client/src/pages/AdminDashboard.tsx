import React, { useState, useEffect } from 'react';
import { api, User } from '../services/api';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Button,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  CircularProgress,
  IconButton,
  List,
  ListItem,
  ListItemText,
  Paper,
  Tabs,
  Tab,
  Alert,
  Divider,
  Checkbox,
  FormControlLabel
} from '@mui/material';
import { Trash2, Edit3, UserPlus, Building, Activity } from 'lucide-react';

export const AdminDashboard: React.FC = () => {
  const [activeTab, setActiveTab] = useState(0);
  const [users, setUsers] = useState<User[]>([]);
  const [depts, setDepts] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // User Dialog State
  const [userOpen, setUserOpen] = useState(false);
  const [editUserId, setEditUserId] = useState<number | null>(null);
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userRole, setUserRole] = useState('Participant');
  const [userDeptId, setUserDeptId] = useState('');

  // Department Dialog State
  const [deptOpen, setDeptOpen] = useState(false);
  const [editDeptId, setEditDeptId] = useState<number | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptDesc, setDeptDesc] = useState('');

  // SMTP Configuration States
  const [smtpHost, setSmtpHost] = useState('');
  const [smtpPort, setSmtpPort] = useState('587');
  const [smtpSecure, setSmtpSecure] = useState(false);
  const [smtpUsername, setSmtpUsername] = useState('');
  const [smtpPassword, setSmtpPassword] = useState('');
  const [smtpSenderName, setSmtpSenderName] = useState('MCC VEMS');
  const [savingSmtp, setSavingSmtp] = useState(false);

  const loadSmtpSettings = async () => {
    try {
      const data = await api.admin.getSmtpSettings();
      if (data) {
        setSmtpHost(data.host || '');
        setSmtpPort(String(data.port || '587'));
        setSmtpSecure(data.secure === 1 || data.secure === true);
        setSmtpUsername(data.username || '');
        setSmtpPassword(data.password || '');
        setSmtpSenderName(data.sender_name || 'MCC VEMS');
      }
    } catch (err: any) {
      console.error('Failed to load SMTP settings:', err);
    }
  };

  const handleSaveSmtp = async () => {
    setSavingSmtp(true);
    try {
      await api.admin.saveSmtpSettings({
        host: smtpHost,
        port: parseInt(smtpPort),
        secure: smtpSecure ? 1 : 0,
        username: smtpUsername,
        password: smtpPassword,
        sender_name: smtpSenderName
      });
      alert('SMTP Configuration saved successfully!');
    } catch (err: any) {
      alert('Failed to save SMTP settings: ' + err.message);
    } finally {
      setSavingSmtp(false);
    }
  };

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const uRes = await api.admin.listUsers();
      const dRes = await api.admin.listDepartments();
      const lRes = await api.admin.getLogs();
      const sRes = await api.admin.getStats();

      setUsers(uRes);
      setDepts(dRes);
      setLogs(lRes);
      setStats(sRes.stats);
      await loadSmtpSettings();
    } catch (err: any) {
      setError(err.message || 'Error loading dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleTabChange = (_e: React.SyntheticEvent, newValue: number) => {
    setActiveTab(newValue);
  };

  // --- Users CRUD handlers ---
  const handleOpenUserDialog = (user?: User) => {
    if (user) {
      setEditUserId(user.id);
      setUserName(user.name);
      setUserEmail(user.email);
      setUserRole(user.role);
      setUserDeptId(user.department_id ? String(user.department_id) : '');
      setUserPassword('');
    } else {
      setEditUserId(null);
      setUserName('');
      setUserEmail('');
      setUserRole('Participant');
      setUserDeptId('');
      setUserPassword('password');
    }
    setUserOpen(true);
  };

  const handleSaveUser = async () => {
    try {
      if (editUserId) {
        await api.admin.updateUser(editUserId, {
          name: userName,
          email: userEmail,
          role: userRole,
          department_id: userDeptId ? parseInt(userDeptId) : null
        });
      } else {
        await api.admin.createUser({
          name: userName,
          email: userEmail,
          password: userPassword,
          role: userRole,
          department_id: userDeptId ? parseInt(userDeptId) : null
        });
      }
      setUserOpen(false);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error saving user.');
    }
  };

  const handleDeleteUser = async (id: number) => {
    if (window.confirm('Are you sure you want to delete this user account?')) {
      try {
        await api.admin.deleteUser(id);
        loadData();
      } catch (err: any) {
        alert(err.message || 'Failed to delete user.');
      }
    }
  };

  // --- Departments CRUD handlers ---
  const handleOpenDeptDialog = (dept?: any) => {
    if (dept) {
      setEditDeptId(dept.id);
      setDeptName(dept.name);
      setDeptDesc(dept.description || '');
    } else {
      setEditDeptId(null);
      setDeptName('');
      setDeptDesc('');
    }
    setDeptOpen(true);
  };

  const handleSaveDept = async () => {
    try {
      if (editDeptId) {
        await api.admin.updateDepartment(editDeptId, { name: deptName, description: deptDesc });
      } else {
        await api.admin.createDepartment({ name: deptName, description: deptDesc });
      }
      setDeptOpen(false);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error saving department.');
    }
  };

  const handleDeleteDept = async (id: number) => {
    if (window.confirm('Are you sure you want to delete this department?')) {
      try {
        await api.admin.deleteDepartment(id);
        loadData();
      } catch (err: any) {
        alert(err.message || 'Failed to delete department.');
      }
    }
  };

  if (loading && !stats) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 1 }}>
      {/* Title */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h5" sx={{ fontWeight: 800 }}>Admin Console</Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary' }}>
            System metrics monitoring, user directory, departments mapping, and audit logs.
          </Typography>
        </Box>
        <Button
          variant="contained"
          color="primary"
          onClick={() => loadData()}
          startIcon={<Activity className="w-4 h-4" />}
          sx={{ borderRadius: '8px' }}
        >
          Refresh Data
        </Button>
      </Box>

      {error && <Alert severity="error" sx={{ mb: 3 }}>{error}</Alert>}

      {/* Telemetry Summary Cards (Tailwind Grid) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
        <Card sx={{ borderLeft: '4px solid #1e3a8a', borderRadius: '12px' }}>
          <CardContent sx={{ py: 2.5 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>TOTAL ACCOUNTS</Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5 }}>{stats?.totalUsers || 0}</Typography>
          </CardContent>
        </Card>
        
        <Card sx={{ borderLeft: '4px solid #8b5cf6', borderRadius: '12px' }}>
          <CardContent sx={{ py: 2.5 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>MEETINGS COMPLETED</Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5 }}>{stats?.totalMeetings || 0}</Typography>
          </CardContent>
        </Card>

        <Card sx={{ borderLeft: '4px solid #10b981', borderRadius: '12px' }}>
          <CardContent sx={{ py: 2.5 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>MEETINGS THIS MONTH</Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5 }}>{stats?.meetingsThisMonth || 0}</Typography>
          </CardContent>
        </Card>

        <Card sx={{ borderLeft: '4px solid #f59e0b', borderRadius: '12px' }}>
          <CardContent sx={{ py: 2.5 }}>
            <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>PENDING ACTION ITEMS</Typography>
            <Typography variant="h4" sx={{ fontWeight: 700, mt: 0.5 }}>{stats?.pendingActionItems || 0}</Typography>
          </CardContent>
        </Card>
      </div>

      {/* Graphs Panel (Tailwind Grid) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <div className="lg:col-span-7">
          <Card sx={{ borderRadius: '12px' }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 3 }}>Monthly Board Meetings Activity</Typography>
              <Box sx={{ width: '100%', height: 180, display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', px: 2 }}>
                {[
                  { month: 'Jan', val: 2 },
                  { month: 'Feb', val: 5 },
                  { month: 'Mar', val: 8 },
                  { month: 'Apr', val: 12 },
                  { month: 'May', val: stats?.totalMeetings || 7 }
                ].map((item, idx) => {
                  const percent = Math.max(10, (item.val / 15) * 100);
                  return (
                    <Box key={idx} sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flexGrow: 1, gap: 1 }}>
                      <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>{item.val}</Typography>
                      <Box sx={{ width: 34, height: `${percent}%`, bgcolor: 'primary.main', borderRadius: '6px 6px 0 0', opacity: 0.85, transition: 'height 0.5s ease' }} />
                      <Typography variant="caption" sx={{ mt: 0.5, fontWeight: 500 }}>{item.month}</Typography>
                    </Box>
                  );
                })}
              </Box>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-5">
          <Card sx={{ borderRadius: '12px', height: '100%' }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2 }}>Recent Activity Breakdown</Typography>
              <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>Meeting Organizers</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{users.filter(u => u.role === 'Meeting Organizer').length}</Typography>
                  </Box>
                  <Box sx={{ width: '100%', height: 6, bgcolor: 'action.hover', borderRadius: 3, overflow: 'hidden' }}>
                    <Box sx={{ width: `${(users.filter(u => u.role === 'Meeting Organizer').length / Math.max(1, users.length)) * 100}%`, height: '100%', bgcolor: 'secondary.main' }} />
                  </Box>
                </Box>
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>Faculty / Participants</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{users.filter(u => u.role === 'Participant').length}</Typography>
                  </Box>
                  <Box sx={{ width: '100%', height: 6, bgcolor: 'action.hover', borderRadius: 3, overflow: 'hidden' }}>
                    <Box sx={{ width: `${(users.filter(u => u.role === 'Participant').length / Math.max(1, users.length)) * 100}%`, height: '100%', bgcolor: 'success.main' }} />
                  </Box>
                </Box>
                <Box>
                  <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                    <Typography variant="body2" sx={{ fontWeight: 500 }}>System Administrators</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{users.filter(u => u.role === 'Admin').length}</Typography>
                  </Box>
                  <Box sx={{ width: '100%', height: 6, bgcolor: 'action.hover', borderRadius: 3, overflow: 'hidden' }}>
                    <Box sx={{ width: `${(users.filter(u => u.role === 'Admin').length / Math.max(1, users.length)) * 100}%`, height: '100%', bgcolor: 'primary.main' }} />
                  </Box>
                </Box>
              </Box>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Tabs panels */}
      <Card sx={{ borderRadius: '12px' }}>
        <Tabs value={activeTab} onChange={handleTabChange} sx={{ borderBottom: 1, borderColor: 'divider', px: 2 }}>
          <Tab label="Users Directory" />
          <Tab label="Departments Manager" />
          <Tab label="Global System Logs" />
          <Tab label="SMTP Configuration" />
        </Tabs>

        {/* Tab 0: Users */}
        {activeTab === 0 && (
          <Box sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="h6" sx={{ fontSize: '1.1rem' }}>Active Accounts Directory</Typography>
              <Button
                variant="contained"
                size="small"
                startIcon={<UserPlus className="w-4 h-4" />}
                onClick={() => handleOpenUserDialog()}
                sx={{ borderRadius: '6px' }}
              >
                Add User Account
              </Button>
            </Box>
            <Paper variant="outlined" sx={{ overflowX: 'auto', borderRadius: '8px' }}>
              <Table>
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>ID</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Name</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Email</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Role</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Department</TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id} hover>
                      <TableCell>{u.id}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{u.name}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell>{u.role}</TableCell>
                      <TableCell>{u.department_name || 'N/A'}</TableCell>
                      <TableCell align="right">
                        <IconButton size="small" color="primary" onClick={() => handleOpenUserDialog(u)}>
                          <Edit3 className="w-4 h-4" />
                        </IconButton>
                        <IconButton size="small" color="error" onClick={() => handleDeleteUser(u.id)}>
                          <Trash2 className="w-4 h-4" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        )}

        {/* Tab 1: Departments */}
        {activeTab === 1 && (
          <Box sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 2 }}>
              <Typography variant="h6" sx={{ fontSize: '1.1rem' }}>Active Departments List</Typography>
              <Button
                variant="contained"
                size="small"
                startIcon={<Building className="w-4 h-4" />}
                onClick={() => handleOpenDeptDialog()}
                sx={{ borderRadius: '6px' }}
              >
                Add Department
              </Button>
            </Box>
            <Paper variant="outlined" sx={{ overflowX: 'auto', borderRadius: '8px' }}>
              <Table>
                <TableHead sx={{ bgcolor: 'action.hover' }}>
                  <TableRow>
                    <TableCell sx={{ fontWeight: 600 }}>ID</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Department Name</TableCell>
                    <TableCell sx={{ fontWeight: 600 }}>Description</TableCell>
                    <TableCell sx={{ fontWeight: 600 }} align="right">Actions</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {depts.map((d) => (
                    <TableRow key={d.id} hover>
                      <TableCell>{d.id}</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>{d.name}</TableCell>
                      <TableCell>{d.description || 'No description provided.'}</TableCell>
                      <TableCell align="right">
                        <IconButton size="small" color="primary" onClick={() => handleOpenDeptDialog(d)}>
                          <Edit3 className="w-4 h-4" />
                        </IconButton>
                        <IconButton size="small" color="error" onClick={() => handleDeleteDept(d.id)}>
                          <Trash2 className="w-4 h-4" />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          </Box>
        )}

        {/* Tab 2: Logs */}
        {activeTab === 2 && (
          <Box sx={{ p: 3 }}>
            <Typography variant="h6" sx={{ fontSize: '1.1rem', mb: 2 }}>Global Audit Logs Activity Tracker</Typography>
            <Paper variant="outlined" sx={{ borderRadius: '8px', maxHeight: 360, overflowY: 'auto' }}>
              <List sx={{ p: 0 }}>
                {logs.map((log, idx) => (
                  <React.Fragment key={log.id || idx}>
                    <ListItem sx={{ py: 1.5 }}>
                      <ListItemText
                        primary={
                          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                            <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                              {log.action}
                            </Typography>
                            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                              {new Date(log.timestamp).toLocaleString()}
                            </Typography>
                          </Box>
                        }
                        secondary={
                          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
                            User: <b>{log.user_name || log.user_email || 'System'}</b> ({log.user_email}) — Detail: {log.details}
                          </Typography>
                        }
                      />
                    </ListItem>
                    {idx < logs.length - 1 && <Divider />}
                  </React.Fragment>
                ))}
                {logs.length === 0 && (
                  <ListItem><ListItemText primary="No audit logs recorded yet." /></ListItem>
                )}
              </List>
            </Paper>
          </Box>
        )}

        {/* Tab 3: SMTP Settings */}
        {activeTab === 3 && (
          <Box sx={{ p: 4, maxWidth: 600 }}>
            <Typography variant="h6" sx={{ fontSize: '1.1rem', mb: 1, color: '#7A1F1F', fontWeight: 600 }}>
              SMTP Server Configuration
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mb: 3 }}>
              Configure SMTP credentials for outgoing faculty meeting minutes distribution. These settings are persisted dynamically in the database.
            </Typography>

            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <TextField
                fullWidth
                label="SMTP Host"
                placeholder="e.g. smtp.gmail.com"
                value={smtpHost}
                onChange={(e) => setSmtpHost(e.target.value)}
                size="small"
              />
              
              <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
                <TextField
                  label="SMTP Port"
                  placeholder="e.g. 587"
                  value={smtpPort}
                  onChange={(e) => setSmtpPort(e.target.value)}
                  size="small"
                  sx={{ flex: 1 }}
                />
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={smtpSecure}
                      onChange={(e) => setSmtpSecure(e.target.checked)}
                    />
                  }
                  label="Use SSL/TLS"
                />
              </Box>

              <TextField
                fullWidth
                label="SMTP Username"
                placeholder="e.g. sender@gmail.com"
                value={smtpUsername}
                onChange={(e) => setSmtpUsername(e.target.value)}
                size="small"
              />

              <TextField
                fullWidth
                label="SMTP Password"
                type="password"
                placeholder="Sender app password"
                value={smtpPassword}
                onChange={(e) => setSmtpPassword(e.target.value)}
                size="small"
              />

              <TextField
                fullWidth
                label="Sender Display Name"
                placeholder="e.g. MCC Botany Dept"
                value={smtpSenderName}
                onChange={(e) => setSmtpSenderName(e.target.value)}
                size="small"
              />

              <Box sx={{ mt: 1 }}>
                <Button
                  variant="contained"
                  onClick={handleSaveSmtp}
                  disabled={savingSmtp}
                  sx={{ 
                    bgcolor: '#7A1F1F', 
                    color: '#FFF5CB', 
                    borderRadius: '6px',
                    '&:hover': { bgcolor: '#5A1515' }
                  }}
                >
                  {savingSmtp ? 'Saving Settings...' : 'Save Configuration'}
                </Button>
              </Box>
            </Box>
          </Box>
        )}
      </Card>

      {/* User Dialog */}
      <Dialog open={userOpen} onClose={() => setUserOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editUserId ? 'Modify User Profile' : 'Register User Account'}</DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <TextField
            fullWidth
            label="Name"
            value={userName}
            onChange={(e) => setUserName(e.target.value)}
            sx={{ mb: 2, mt: 1 }}
          />
          <TextField
            fullWidth
            label="Email"
            value={userEmail}
            onChange={(e) => setUserEmail(e.target.value)}
            sx={{ mb: 2 }}
          />
          {!editUserId && (
            <TextField
              fullWidth
              label="Password"
              type="password"
              value={userPassword}
              onChange={(e) => setUserPassword(e.target.value)}
              sx={{ mb: 2 }}
            />
          )}
          <TextField
            fullWidth
            select
            label="System Role"
            value={userRole}
            onChange={(e) => setUserRole(e.target.value)}
            sx={{ mb: 2 }}
          >
            <MenuItem value="Admin">Admin</MenuItem>
            <MenuItem value="Meeting Organizer">Meeting Organizer</MenuItem>
            <MenuItem value="Participant">Participant</MenuItem>
          </TextField>
          <TextField
            fullWidth
            select
            label="Department"
            value={userDeptId}
            onChange={(e) => setUserDeptId(e.target.value)}
            helperText="Link account to department reviews"
          >
            <MenuItem value="">None / Administrative</MenuItem>
            {depts.map((d) => (
              <MenuItem key={d.id} value={d.id}>{d.name}</MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setUserOpen(false)}>Cancel</Button>
          <Button onClick={handleSaveUser} variant="contained">Save</Button>
        </DialogActions>
      </Dialog>

      {/* Department Dialog */}
      <Dialog open={deptOpen} onClose={() => setDeptOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>{editDeptId ? 'Modify Department Details' : 'Add New Department'}</DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <TextField
            fullWidth
            label="Department Name"
            value={deptName}
            onChange={(e) => setDeptName(e.target.value)}
            sx={{ mb: 2, mt: 1 }}
          />
          <TextField
            fullWidth
            label="Description"
            multiline
            rows={3}
            value={deptDesc}
            onChange={(e) => setDeptDesc(e.target.value)}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeptOpen(false)}>Cancel</Button>
          <Button onClick={handleSaveDept} variant="contained">Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};
