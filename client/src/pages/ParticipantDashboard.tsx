import React, { useState, useEffect } from 'react';
import { api, Meeting, ActionItem, MoM } from '../services/api';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Paper,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  List,
  ListItem,
  ListItemText,
  Divider,
  Alert
} from '@mui/material';
import { CheckSquare, Calendar, Download, MessageSquare } from 'lucide-react';

export const ParticipantDashboard: React.FC = () => {
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [loading, setLoading] = useState(true);


  // Detail Modal States
  const [detailOpen, setDetailOpen] = useState(false);
  const [selectedMeeting, setSelectedMeeting] = useState<Meeting | null>(null);
  const [selectedMom, setSelectedMom] = useState<MoM | null>(null);
  const [comments, setComments] = useState<any[]>([]);
  const [newComment, setNewComment] = useState('');

  // Assigned tasks list compiled dynamically
  const [tasks, setTasks] = useState<Array<{ meetingId: number; meetingTitle: string; item: ActionItem }>>([]);

  const loadData = async () => {
    setLoading(true);
    try {
      const stored = localStorage.getItem('zoom_mom_user');
      const u = stored ? JSON.parse(stored) : null;


      const list = await api.meetings.list();
      setMeetings(list);

      // Compile tasks assigned to this user from completed MoMs
      const compiledTasks: Array<{ meetingId: number; meetingTitle: string; item: ActionItem }> = [];
      
      for (const m of list) {
        if (m.status === 'Completed') {
          try {
            const momData = await api.mom.get(m.id);
            if (momData && momData.action_items) {
              const matched = momData.action_items.filter(
                (item) =>
                  item.responsible_person &&
                  u &&
                  (item.responsible_person.toLowerCase().includes(u.name.toLowerCase()) ||
                    u.name.toLowerCase().includes(item.responsible_person.toLowerCase()) ||
                    item.responsible_person.toLowerCase().includes('faculty') ||
                    item.responsible_person.toLowerCase().includes('participant'))
              );
              
              matched.forEach(item => {
                compiledTasks.push({
                  meetingId: m.id,
                  meetingTitle: m.title,
                  item
                });
              });
            }
          } catch (e) {
            // MoM might not be generated yet
          }
        }
      }
      setTasks(compiledTasks);
    } catch (err) {
      console.error('Error loading participant dashboard:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleTaskStatus = async (meetingId: number, itemId: string, currentStatus: string) => {
    const nextStatus = currentStatus === 'Completed' ? 'Pending' : 'Completed';
    try {
      await api.mom.updateActionItemStatus(meetingId, itemId, nextStatus);
      // Reload compilation
      loadData();
    } catch (err: any) {
      alert(err.message || 'Error updating status.');
    }
  };

  const handleOpenDetailDialog = async (meeting: Meeting) => {
    setSelectedMeeting(meeting);
    setLoading(true);
    try {
      const momData = await api.mom.get(meeting.id);
      setSelectedMom(momData);
      const comms = await api.mom.getComments(meeting.id);
      setComments(comms);
      setDetailOpen(true);
    } catch (err) {
      setSelectedMom(null);
      setComments([]);
      setDetailOpen(true);
    } finally {
      setLoading(false);
    }
  };

  const handleAddComment = async () => {
    if (!selectedMeeting || !newComment.trim()) return;
    try {
      const added = await api.mom.addComment(selectedMeeting.id, newComment);
      setComments([...comments, added]);
      setNewComment('');
    } catch (err: any) {
      alert(err.message);
    }
  };

  if (loading && meetings.length === 0) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '60vh' }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ flexGrow: 1 }}>
      {/* Title */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h5" sx={{ fontWeight: 800 }}>Participant Dashboard</Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary' }}>
          Retrieve board documents, inspect meeting points and key notes structures, and check off assigned action items.
        </Typography>
      </Box>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
        {/* Action Items List */}
        <div className="md:col-span-7">
          <Card sx={{ borderRadius: '12px', minHeight: 400 }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                <CheckSquare className="w-5 h-5 text-primary.main" /> My Assigned Actions & Tasks
              </Typography>
              
              <Paper variant="outlined" sx={{ borderRadius: '8px', overflow: 'hidden' }}>
                <Table>
                  <TableHead sx={{ bgcolor: 'action.hover' }}>
                    <TableRow>
                      <TableCell sx={{ fontWeight: 600 }}>Task Description</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Meeting Source</TableCell>
                      <TableCell sx={{ fontWeight: 600 }}>Deadline</TableCell>
                      <TableCell sx={{ fontWeight: 600 }} align="right">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {tasks.map((t, idx) => (
                      <TableRow key={t.item.id || idx} hover>
                        <TableCell sx={{ fontSize: '0.85rem' }}>{t.item.task}</TableCell>
                        <TableCell sx={{ fontSize: '0.85rem', fontWeight: 600 }}>{t.meetingTitle}</TableCell>
                        <TableCell sx={{ fontSize: '0.85rem' }}>{t.item.deadline}</TableCell>
                        <TableCell align="right">
                          <Chip
                            size="small"
                            label={t.item.status || 'Pending'}
                            color={t.item.status === 'Completed' ? 'success' : 'warning'}
                            onClick={() => handleToggleTaskStatus(t.meetingId, t.item.id || '', t.item.status || 'Pending')}
                            sx={{ cursor: 'pointer', fontWeight: 600 }}
                          />
                        </TableCell>
                      </TableRow>
                    ))}
                    {tasks.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} align="center" sx={{ py: 6, color: 'text.secondary' }}>
                          No action items assigned to you. Perfect!
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </Paper>
            </CardContent>
          </Card>
        </div>

        {/* Board Sessions Calendar */}
        <div className="md:col-span-5">
          <Card sx={{ borderRadius: '12px' }}>
            <CardContent>
              <Typography variant="subtitle1" sx={{ fontWeight: 700, mb: 2, display: 'flex', alignItems: 'center', gap: 1 }}>
                <Calendar className="w-5 h-5 text-secondary.main" /> Workspace Roster Sessions
              </Typography>

              <List sx={{ p: 0 }}>
                {meetings.map((m) => (
                  <React.Fragment key={m.id}>
                    <ListItem
                      sx={{ py: 1.5, px: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>{m.title}</Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {m.date} at {m.time} | Venue: {m.venue}
                        </Typography>
                      </Box>
                      <Button
                        variant="outlined"
                        size="small"
                        onClick={() => handleOpenDetailDialog(m)}
                        sx={{ borderRadius: '6px' }}
                      >
                        Inspect MoM
                      </Button>
                    </ListItem>
                    <Divider />
                  </React.Fragment>
                ))}
              </List>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* MoM Detail Inspector Dialog */}
      <Dialog open={detailOpen} onClose={() => setDetailOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>{selectedMeeting?.title || 'Minutes of Meeting Details'}</DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          {!selectedMom ? (
            <Alert severity="info">
              Minutes of Meeting summary has not been finalized yet for this board session.
            </Alert>
          ) : (
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: 'primary.main' }}>
                Executive Summary
              </Typography>
              <Typography variant="body2" sx={{ mb: 3, lineHeight: 1.6, color: 'text.primary', bgcolor: 'action.hover', p: 2, borderRadius: '8px' }}>
                {selectedMom.summary}
              </Typography>

              {/* Decisions */}
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, color: 'primary.main' }}>
                Decisions Taken
              </Typography>
              <List sx={{ p: 0, mb: 3 }}>
                {selectedMom.decisions && selectedMom.decisions.map((dec, idx) => (
                  <ListItem key={idx} sx={{ py: 0.5, px: 1, bgcolor: 'action.hover', borderRadius: '4px', mb: 0.5 }}>
                    <ListItemText primary={<Typography variant="body2" sx={{ fontSize: '0.85rem' }}>✓ {dec}</Typography>} />
                  </ListItem>
                ))}
              </List>

              {/* Signatures status banner */}
              <Box sx={{ border: '1px solid', borderColor: 'divider', borderRadius: '8px', p: 2, mb: 3, display: 'flex', gap: 3 }}>
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>Faculty Recorder Sign</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: selectedMom.faculty_signature ? 'success.main' : 'error.main' }}>
                    {selectedMom.faculty_signature || 'Not Signed'}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>HOD Approval</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: selectedMom.hod_signature ? 'success.main' : 'error.main' }}>
                    {selectedMom.hod_signature || 'Not Signed'}
                  </Typography>
                </Box>
                <Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>Principal Sign-off</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: selectedMom.principal_signature ? 'success.main' : 'error.main' }}>
                    {selectedMom.principal_signature || 'Not Signed'}
                  </Typography>
                </Box>
              </Box>

              {/* Comments Section */}
              <Divider sx={{ my: 2 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1, display: 'flex', alignItems: 'center', gap: 1 }}>
                <MessageSquare className="w-4 h-4" /> Discussion Feed & Comments
              </Typography>
              <List sx={{ p: 0, mb: 2 }}>
                {comments.map((comm) => (
                  <ListItem key={comm.id} sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: '8px', mb: 1, display: 'block' }}>
                    <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                      <Typography variant="subtitle2" sx={{ fontSize: '0.8rem', fontWeight: 600 }}>
                        {comm.user_name} ({comm.user_role})
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                        {new Date(comm.created_at).toLocaleString()}
                      </Typography>
                    </Box>
                    <Typography variant="body2" sx={{ fontSize: '0.85rem' }}>{comm.comment}</Typography>
                  </ListItem>
                ))}
              </List>

              <Box sx={{ display: 'flex', gap: 1 }}>
                <TextField
                  fullWidth
                  size="small"
                  placeholder="Ask a question or add a review comment..."
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                />
                <Button variant="contained" onClick={handleAddComment}>Comment</Button>
              </Box>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDetailOpen(false)}>Close</Button>
          {selectedMom && (
            <>
              <Button
                variant="outlined"
                color="success"
                startIcon={<Download className="w-4 h-4" />}
                href={`http://localhost:5001/api/export/${selectedMeeting?.id}/pdf?token=${localStorage.getItem('zoom_mom_token') || ''}`}
                target="_blank"
              >
                PDF
              </Button>
              <Button
                variant="outlined"
                color="success"
                startIcon={<Download className="w-4 h-4" />}
                href={`http://localhost:5001/api/export/${selectedMeeting?.id}/docx?token=${localStorage.getItem('zoom_mom_token') || ''}`}
                target="_blank"
              >
                Word
              </Button>
            </>
          )}
        </DialogActions>
      </Dialog>
    </Box>
  );
};
