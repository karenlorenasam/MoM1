const API_BASE_URL = 'http://localhost:5001/api';

// Helper to get authorization headers
const getHeaders = () => {
  const headers: HeadersInit = {
    'Content-Type': 'application/json',
  };
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('zoom_mom_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const openAiKey = localStorage.getItem('openai_api_key');
    if (openAiKey) {
      headers['X-OpenAI-API-Key'] = openAiKey;
    }
    const nvidiaKey = localStorage.getItem('nvidia_api_key');
    if (nvidiaKey) {
      headers['x-nvidia-api-key'] = nvidiaKey;
    }
  }
  return headers;
};

// Handle response wrapper
const handleResponse = async (res: Response) => {
  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    throw new Error(errorData.message || `HTTP error! Status: ${res.status}`);
  }
  return res.json();
};

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'Admin' | 'Meeting Organizer' | 'Participant';
  department_id?: number;
  department_name?: string;
  created_at?: string;
}

export interface Meeting {
  id: number;
  title: string;
  agenda: string;
  date: string;
  time: string;
  venue: string;
  status: 'Scheduled' | 'Live' | 'Completed';
  organizer_id: number;
  organizer_name?: string;
  department_name?: string;
  department_id?: number;
  created_at?: string;
  participants?: Participant[];
  generatedMinutes?: { id: number; status: string; summary: string; decisions: any } | null;
  template_id?: number | string;
}

export interface Participant {
  id?: number;
  meeting_id?: number;
  zoom_id?: string;
  user_id?: number;
  name: string;
  email?: string;
  join_time?: string | null;
  leave_time?: string | null;
  speaking_duration?: number;
  attendance_status: 'Present' | 'Absent';
}

export interface TranscriptLine {
  id: number;
  meeting_id: number;
  speaker_name: string;
  speaker_zoom_id?: string;
  speaker_id?: number;
  text: string;
  timestamp: string;
  relative_time: string;
}

export interface AgendaDiscussion {
  agenda: string;
  discussion: string;
}

export interface ActionItem {
  id?: string;
  status?: 'Pending' | 'In Progress' | 'Completed';
  task: string;
  responsible_person: string;
  deadline: string;
}

export interface MoM {
  id: number;
  meeting_id: number;
  summary: string;
  agenda_discussion: AgendaDiscussion[];
  decisions: string[];
  action_items: ActionItem[];
  status: 'Draft' | 'Pending HOD Approval' | 'Pending Principal Approval' | 'Approved' | 'Rejected';
  faculty_signature?: string;
  hod_signature?: string;
  principal_signature?: string;
  recommendations?: string;
  benediction?: string;
  template_id?: number | string;
  sections?: any;
  speaker_mapping?: Record<string, string>;
  detected_speakers?: string[];
  participants?: string[];
  updated_at: string;
  created_at: string;
}

export interface TemplateSection {
  id: string;
  label: string;
  visible: boolean;
}

export interface Template {
  id: number;
  name: string;
  description: string;
  department?: string;
  committee?: string;
  sections: TemplateSection[];
  created_by?: number;
  created_at?: string;
}

export interface MoMComment {
  id: number;
  meeting_id: number;
  user_id: number;
  user_name: string;
  user_role: string;
  comment: string;
  created_at: string;
}

export interface Notification {
  id: number;
  user_id: number;
  title: string;
  message: string;
  read: boolean;
  created_at: string;
}

export const api = {
  auth: {
    login: async (credentials: any): Promise<{ token: string; user: User }> => {
      const res = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(credentials),
      });
      const data = await handleResponse(res);
      if (typeof window !== 'undefined') {
        localStorage.setItem('zoom_mom_token', data.token);
        localStorage.setItem('zoom_mom_user', JSON.stringify(data.user));
      }
      return data;
    },

    register: async (userData: any): Promise<{ token: string; user: User }> => {
      const res = await fetch(`${API_BASE_URL}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData),
      });
      const data = await handleResponse(res);
      if (typeof window !== 'undefined') {
        localStorage.setItem('zoom_mom_token', data.token);
        localStorage.setItem('zoom_mom_user', JSON.stringify(data.user));
      }
      return data;
    },

    logout: () => {
      if (typeof window !== 'undefined') {
        localStorage.removeItem('zoom_mom_token');
        localStorage.removeItem('zoom_mom_user');
      }
    },

    me: async (): Promise<{ user: User }> => {
      const res = await fetch(`${API_BASE_URL}/auth/me`, {
        headers: getHeaders(),
      });
      return handleResponse(res);
    },

    changePassword: async (passwords: any): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/auth/change-password`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(passwords),
      });
      return handleResponse(res);
    },

    getUser: (): User | null => {
      if (typeof window !== 'undefined') {
        const user = localStorage.getItem('zoom_mom_user');
        return user ? JSON.parse(user) : null;
      }
      return null;
    }
  },

  meetings: {
    list: async (search?: string, status?: string): Promise<Meeting[]> => {
      let url = `${API_BASE_URL}/meetings`;
      const params = new URLSearchParams();
      if (search) params.append('search', search);
      if (status) params.append('status', status);
      
      const queryStr = params.toString();
      if (queryStr) url += `?${queryStr}`;

      const res = await fetch(url, { headers: getHeaders() });
      return handleResponse(res);
    },

    get: async (id: string | number): Promise<Meeting> => {
      const res = await fetch(`${API_BASE_URL}/meetings/${id}`, { headers: getHeaders() });
      return handleResponse(res);
    },

    uploadRecording: async (
      meetingId: string | number,
      file: File,
      onProgress?: (percent: number) => void
    ): Promise<any> => {
      return new Promise((resolve, reject) => {
        const formData = new FormData();
        formData.append('file', file);

        const xhr = new XMLHttpRequest();
        xhr.open('POST', `${API_BASE_URL}/meetings/${meetingId}/recording`);
        xhr.timeout = 360000; // 6-minute timeout

        const token = localStorage.getItem('zoom_mom_token');
        const openAiKey = localStorage.getItem('openai_api_key');
        const nvidiaKey = localStorage.getItem('nvidia_api_key');

        if (token) {
          xhr.setRequestHeader('Authorization', `Bearer ${token}`);
        }
        if (openAiKey) {
          xhr.setRequestHeader('X-OpenAI-API-Key', openAiKey);
        }
        if (nvidiaKey) {
          xhr.setRequestHeader('x-nvidia-api-key', nvidiaKey);
        }

        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable && onProgress) {
            const percent = Math.round((event.loaded / event.total) * 100);
            onProgress(percent);
          }
        };

        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) {
            try {
              resolve(JSON.parse(xhr.responseText));
            } catch (err) {
              resolve(xhr.responseText);
            }
          } else {
            try {
              const errData = JSON.parse(xhr.responseText);
              // Prefer the specific error detail over the generic message
              const msg = errData.message || errData.error || `HTTP error! Status: ${xhr.status}`;
              reject(new Error(msg));
            } catch (e) {
              reject(new Error(`HTTP error! Status: ${xhr.status}`));
            }
          }
        };

        xhr.onerror = () => {
          reject(new Error('Network connection interrupted during upload.'));
        };

        xhr.ontimeout = () => {
          reject(new Error('Audio upload and processing timed out. Please check the Meeting History page in a few minutes as the server may still be processing it in the background.'));
        };

        xhr.send(formData);
      });
    },

    create: async (meetingData: Partial<Meeting>): Promise<Meeting> => {
      const res = await fetch(`${API_BASE_URL}/meetings`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(meetingData),
      });
      return handleResponse(res);
    },

    createFromKeynotes: async (keynoteData: {
      title: string;
      date: string;
      time?: string;
      attendees: string[];
      keynotes: Array<{ speaker: string; text: string }>;
      templateId?: string;
    }): Promise<{ message: string; meetingId: number; momId: number }> => {
      const res = await fetch(`${API_BASE_URL}/meetings/keynotes`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(keynoteData),
      });
      return handleResponse(res);
    },

    update: async (id: string | number, meetingData: Partial<Meeting>): Promise<Meeting> => {
      const res = await fetch(`${API_BASE_URL}/meetings/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(meetingData),
      });
      return handleResponse(res);
    },

    delete: async (id: string | number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/meetings/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      return handleResponse(res);
    },

    syncParticipants: async (id: string | number, user_ids: number[]): Promise<{ count: number }> => {
      const res = await fetch(`${API_BASE_URL}/meetings/${id}/participants`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ user_ids }),
      });
      return handleResponse(res);
    },

    getAttendance: async (id: string | number): Promise<{
      meeting: { title: string; date: string };
      stats: { total: number; present: number; absent: number; attendanceRate: number };
      attendance: Participant[];
      speakingTimes: Array<{ name: string; durationMins: number; sharePercentage: number }>;
    }> => {
      const res = await fetch(`${API_BASE_URL}/meetings/${id}/attendance`, { headers: getHeaders() });
      return handleResponse(res);
    }
  },

  mom: {
    get: async (meetingId: string | number): Promise<MoM> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}`, { headers: getHeaders() });
      return handleResponse(res);
    },

    generate: async (meetingId: string | number, templateId?: string | number): Promise<MoM> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/generate`, {
        method: 'POST',
        headers: {
          ...getHeaders(),
          'Content-Type': 'application/json'
        },
        body: templateId ? JSON.stringify({ templateId }) : undefined
      });
      return handleResponse(res);
    },

    update: async (meetingId: string | number, momData: Partial<MoM>): Promise<MoM> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(momData),
      });
      return handleResponse(res);
    },

    getTranscripts: async (meetingId: string | number): Promise<TranscriptLine[]> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/transcript`, { headers: getHeaders() });
      return handleResponse(res);
    },

    updateTranscriptLine: async (meetingId: string | number, lineId: number, data: Partial<TranscriptLine>): Promise<TranscriptLine> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/transcript/${lineId}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },

    addTranscriptLine: async (meetingId: string | number, data: Partial<TranscriptLine>): Promise<TranscriptLine> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/transcript`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },

    getComments: async (meetingId: string | number): Promise<MoMComment[]> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/comments`, { headers: getHeaders() });
      return handleResponse(res);
    },

    addComment: async (meetingId: string | number, comment: string): Promise<MoMComment> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/comments`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ comment }),
      });
      return handleResponse(res);
    },

    updateActionItemStatus: async (meetingId: string | number, itemId: string, status: string): Promise<MoM> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/action-items/${itemId}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify({ status }),
      });
      return handleResponse(res);
    },

    applySpeakerMapping: async (meetingId: string | number, speakerMapping: any): Promise<MoM> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/apply-speaker-mapping`, {
        method: 'POST',
        headers: {
          ...getHeaders(),
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ speakerMapping })
      });
      return handleResponse(res);
    },

    sendMomEmail: async (meetingId: number | string, selectedEmails: string[]): Promise<{ message: string; recipients: string[]; previewUrl?: string; messageId?: string }> => {
      const res = await fetch(`${API_BASE_URL}/mom/${meetingId}/send-email`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ recipients: selectedEmails }),
      });
      return handleResponse(res);
    }
  },

  templates: {
    list: async (): Promise<Template[]> => {
      const res = await fetch(`${API_BASE_URL}/templates`, { headers: getHeaders() });
      return handleResponse(res);
    },

    get: async (id: number | string): Promise<Template> => {
      const res = await fetch(`${API_BASE_URL}/templates/${id}`, { headers: getHeaders() });
      return handleResponse(res);
    },

    create: async (data: Partial<Template>): Promise<Template> => {
      const res = await fetch(`${API_BASE_URL}/templates`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },

    update: async (id: number | string, data: Partial<Template>): Promise<Template> => {
      const res = await fetch(`${API_BASE_URL}/templates/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(data),
      });
      return handleResponse(res);
    },

    delete: async (id: number | string): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/templates/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      return handleResponse(res);
    }
  },

  notifications: {
    list: async (): Promise<Notification[]> => {
      const res = await fetch(`${API_BASE_URL}/notifications`, { headers: getHeaders() });
      return handleResponse(res);
    },

    markRead: async (id: number | string): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/notifications/${id}/read`, {
        method: 'PUT',
        headers: getHeaders(),
      });
      return handleResponse(res);
    },

    markAllRead: async (): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/notifications/read-all`, {
        method: 'PUT',
        headers: getHeaders(),
      });
      return handleResponse(res);
    }
  },

  admin: {
    listUsers: async (): Promise<User[]> => {
      const res = await fetch(`${API_BASE_URL}/admin/users`, { headers: getHeaders() });
      return handleResponse(res);
    },
    createUser: async (userData: any): Promise<{ message: string; userId: number }> => {
      const res = await fetch(`${API_BASE_URL}/admin/users`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(userData),
      });
      return handleResponse(res);
    },
    updateUser: async (id: number, userData: any): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/admin/users/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(userData),
      });
      return handleResponse(res);
    },
    deleteUser: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/admin/users/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    listDepartments: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/admin/departments`, { headers: getHeaders() });
      return handleResponse(res);
    },
    createDepartment: async (deptData: any): Promise<{ message: string; departmentId: number }> => {
      const res = await fetch(`${API_BASE_URL}/admin/departments`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(deptData),
      });
      return handleResponse(res);
    },
    updateDepartment: async (id: number, deptData: any): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/admin/departments/${id}`, {
        method: 'PUT',
        headers: getHeaders(),
        body: JSON.stringify(deptData),
      });
      return handleResponse(res);
    },
    deleteDepartment: async (id: number): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/admin/departments/${id}`, {
        method: 'DELETE',
        headers: getHeaders(),
      });
      return handleResponse(res);
    },
    getStats: async (): Promise<{
      stats: {
        totalUsers: number;
        totalMeetings: number;
        meetingsThisMonth: number;
        pendingActionItems: number;
      };
    }> => {
      const res = await fetch(`${API_BASE_URL}/admin/stats`, { headers: getHeaders() });
      return handleResponse(res);
    },
    getLogs: async (): Promise<any[]> => {
      const res = await fetch(`${API_BASE_URL}/admin/logs`, { headers: getHeaders() });
      return handleResponse(res);
    },
    getSmtpSettings: async (): Promise<any> => {
      const res = await fetch(`${API_BASE_URL}/admin/smtp-settings`, { headers: getHeaders() });
      return handleResponse(res);
    },
    saveSmtpSettings: async (settingsData: any): Promise<{ message: string }> => {
      const res = await fetch(`${API_BASE_URL}/admin/smtp-settings`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(settingsData),
      });
      return handleResponse(res);
    }
  },
  export: {
    emailPDF: async (meetingId: number | string, body: { speakerMapping?: any; recipients?: string[] }): Promise<{ message: string; recipients: string[]; previewUrl?: string }> => {
      const res = await fetch(`${API_BASE_URL}/export/${meetingId}/email`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(body),
      });
      return handleResponse(res);
    }
  }
};
