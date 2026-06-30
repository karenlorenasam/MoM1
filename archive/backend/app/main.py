import os
import json
import datetime
from typing import Dict, List, Any, Optional
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Depends, Header
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .config import settings
from .services.ai_processor import AIProcessor
from .services.websocket_handler import manager

app = FastAPI(title=settings.PROJECT_NAME)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- In-Memory Datastore mimicking DB & seeding default data ---
class Store:
    users = {
        1: {"id": 1, "name": "College Admin", "email": "admin@college.edu", "password": "password", "role": "Admin", "tier": "Enterprise"},
        2: {"id": 2, "name": "Dr. Joyce (HOD)", "email": "hod@college.edu", "password": "password", "role": "HOD", "tier": "Pro"},
        3: {"id": 3, "name": "Prof. Rahul (Faculty)", "email": "faculty@college.edu", "password": "password", "role": "Faculty", "tier": "Free"},
        4: {"id": 4, "name": "Joyce Member", "email": "member@college.edu", "password": "password", "role": "Committee Member", "tier": "Free"},
        5: {"id": 5, "name": "College Principal", "email": "principal@college.edu", "password": "password", "role": "Principal", "tier": "Enterprise"},
    }
    
    meetings = {
        1: {
            "id": 1,
            "title": "Board of Studies Curriculum Review",
            "agenda": "Review sixth-semester computer science electives; Discuss introduction of Cloud Computing & Kubernetes; Review credit allocation for laboratory courses.",
            "date": (datetime.date.today() - datetime.timedelta(days=1)).isoformat(),
            "start_time": "10:30 AM",
            "duration": 45,
            "venue": "Zoom Room B",
            "status": "Completed",
            "created_by": 2,
            "creator_name": "Dr. Joyce (HOD)"
        },
        2: {
            "id": 2,
            "title": "Annual Fest Budget Planning",
            "agenda": "Finalize total budget allocation for cultural and tech events; Draft sponsorship decks; Review quotes from stage vendors.",
            "date": (datetime.date.today() + datetime.timedelta(days=2)).isoformat(),
            "start_time": "02:00 PM",
            "duration": 60,
            "venue": "Conference Hall",
            "status": "Scheduled",
            "created_by": 2,
            "creator_name": "Dr. Joyce (HOD)"
        }
    }
    
    participants = {
        1: [
            {"zoom_id": "zoom_joyce", "name": "Dr. Joyce (HOD)", "email": "hod@college.edu", "attendance_status": "Present", "duration": 45, "join_time": "10:30 AM", "leave_time": "11:15 AM"},
            {"zoom_id": "zoom_rahul", "name": "Prof. Rahul (Faculty)", "email": "faculty@college.edu", "attendance_status": "Present", "duration": 43, "join_time": "10:32 AM", "leave_time": "11:15 AM"},
            {"zoom_id": "zoom_member", "name": "Joyce Member", "email": "member@college.edu", "attendance_status": "Present", "duration": 40, "join_time": "10:35 AM", "leave_time": "11:15 AM"},
            {"zoom_id": "zoom_external", "name": "Dr. Sarah (External Expert)", "email": "sarah.ext@univ.edu", "attendance_status": "Present", "duration": 35, "join_time": "10:40 AM", "leave_time": "11:15 AM"},
            {"zoom_id": "zoom_absent", "name": "Prof. Amit (Faculty)", "email": "amit@college.edu", "attendance_status": "Absent", "duration": 0, "join_time": None, "leave_time": None}
        ],
        2: [
            {"zoom_id": "zoom_joyce", "name": "Dr. Joyce (HOD)", "email": "hod@college.edu", "attendance_status": "Absent", "duration": 0},
            {"zoom_id": "zoom_rahul", "name": "Prof. Rahul (Faculty)", "email": "faculty@college.edu", "attendance_status": "Absent", "duration": 0}
        ]
    }
    
    transcripts = {
        1: [
            {"id": 1, "meeting_id": 1, "speaker_name": "Dr. Joyce (HOD)", "speaker_zoom_id": "zoom_joyce", "text": "Welcome board members. Let us begin our curriculum review session for the Computer Science department. Today we want to focus on sixth-semester electives.", "relative_time": "00:00:10"},
            {"id": 2, "meeting_id": 1, "speaker_name": "Prof. Rahul (Faculty)", "speaker_zoom_id": "zoom_rahul", "text": "Thank you, Dr. Joyce. I propose introducing a new course on Cloud Computing and Kubernetes. Containerization is highly requested by our industry recruiters.", "relative_time": "00:01:05"},
            {"id": 3, "meeting_id": 1, "speaker_name": "Dr. Sarah (External Expert)", "speaker_zoom_id": "zoom_external", "text": "I support this proposal. However, we must ensure it is not purely theoretical. Students need hands-on laboratory exercises with cloud platforms.", "relative_time": "00:02:15"},
            {"id": 4, "meeting_id": 1, "speaker_name": "Joyce Member", "speaker_zoom_id": "zoom_member", "text": "Agreed. If we make it a lab-oriented elective, what should the credits breakdown look like? Can we do 3 credits for theory and 1 credit for lab sessions?", "relative_time": "00:03:40"},
            {"id": 5, "meeting_id": 1, "speaker_name": "Prof. Rahul (Faculty)", "speaker_zoom_id": "zoom_rahul", "text": "A 3-1 credits breakdown fits the department structure perfectly. I can draft the course topics and outline the lab experiments.", "relative_time": "00:05:00"},
            {"id": 6, "meeting_id": 1, "speaker_name": "Dr. Joyce (HOD)", "speaker_zoom_id": "zoom_joyce", "text": "Excellent. Let us finalize this. Rahul, please design the complete course syllabus and lab manual contents. We need to submit it by next Monday.", "relative_time": "00:06:30"},
            {"id": 7, "meeting_id": 1, "speaker_name": "Prof. Rahul (Faculty)", "speaker_zoom_id": "zoom_rahul", "text": "Sure, I will draft the syllabus outline and email the document to the committee by next Monday, May 25th.", "relative_time": "00:07:45"},
            {"id": 8, "meeting_id": 1, "speaker_name": "Joyce Member", "speaker_zoom_id": "zoom_member", "text": "I will prepare the comparative credits analysis of other colleges for the board report.", "relative_time": "00:08:50"},
            {"id": 9, "meeting_id": 1, "speaker_name": "Dr. Joyce (HOD)", "speaker_zoom_id": "zoom_joyce", "text": "Thank you, Joyce. Let us confirm the decision. The cloud elective is approved for sixth-semester students. We will convene next week for final sign-off.", "relative_time": "00:10:15"}
        ],
        2: []
    }
    
    moms = {
        1: {
            "id": 1,
            "meeting_id": 1,
            "summary": "The curriculum review committee met to evaluate updates for the Computer Science syllabus. The principal decision taken was to introduce a new elective on Cloud Computing & Kubernetes for sixth-semester students. The course will feature a combined lecture and practical laboratory format to boost practical skillsets.",
            "agenda_discussion": [
                {"agenda": "Cloud Elective Course Proposal", "discussion": "Prof. Rahul presented the rationale for Cloud Computing and Kubernetes. Dr. Sarah supported this with the recommendation of including a solid lab component."},
                {"agenda": "Credit Allocation Structure", "discussion": "The committee deliberated on credit division and finalized a 3-credit theory plus 1-credit practical structure."}
            ],
            "decisions": [
                "Approved the introduction of Cloud Computing & Kubernetes as a sixth semester elective.",
                "Approved the 3-1 credit allocation model for the new elective course."
            ],
            "action_items": [
                {"id": "item_1", "task": "Design course syllabus outline and draft lab manual exercises.", "responsible_person": "Prof. Rahul (Faculty)", "deadline": "By next Monday", "status": "Pending"},
                {"id": "item_2", "task": "Prepare credit comparison index sheet across autonomous institutes.", "responsible_person": "Joyce Member", "deadline": "Next Wednesday", "status": "In Progress"}
            ],
            "status": "Pending HOD Approval",
            "faculty_signature": "Prof. Rahul (Signed via App on May 24, 2026)",
            "hod_signature": None,
            "principal_signature": None,
            "recommendations": "It is recommended to allocate a cloud sandbox environment budget of $200 per student for containerization labs.",
            "benediction": "The curriculum committee meeting concluded with a short thanksgiving prayer led by Prof. Rahul.",
            "template_id": 1,
            "updated_at": datetime.datetime.now().isoformat(),
            "created_at": datetime.datetime.now().isoformat()
        }
    }
    
    templates = {
        1: {
            "id": 1,
            "name": "Academic Board Template",
            "description": "Default template for department curriculum reviews, syllabus updates, and board of studies meetings.",
            "department": "CSE",
            "committee": "Board of Studies",
            "sections": [
                {"id": "logo_header", "label": "College Logo & Letterhead Header", "visible": True},
                {"id": "doc_title", "label": "Minutes Document Title", "visible": True},
                {"id": "metadata", "label": "Meeting Metadata Panel (Date, Venue, Time)", "visible": True},
                {"id": "agenda", "label": "1. Meeting Agenda", "visible": True},
                {"id": "attendance", "label": "2. Attendance & Roster Roll Call", "visible": True},
                {"id": "summary", "label": "3. Executive Summary", "visible": True},
                {"id": "discussion", "label": "4. Agenda Topics & Discussion Summaries", "visible": True},
                {"id": "decisions", "label": "5. Official Board Decisions", "visible": True},
                {"id": "action_items", "label": "6. Action Items & Accountability Tracker", "visible": True},
                {"id": "recommendations", "label": "8. Institutional Recommendations", "visible": True},
                {"id": "benediction", "label": "9. Closing Benediction", "visible": True},
                {"id": "signatures", "label": "7. Digital Signatures & Approvals", "visible": True}
            ]
        },
        2: {
            "id": 2,
            "name": "Corporate General Template",
            "description": "Standard template for administrative, budget, or event logistics planning meetings.",
            "department": "Admin",
            "committee": "Planning Committee",
            "sections": [
                {"id": "doc_title", "label": "Minutes Document Title", "visible": True},
                {"id": "metadata", "label": "Meeting Metadata Panel (Date, Venue, Time)", "visible": True},
                {"id": "agenda", "label": "1. Meeting Agenda", "visible": True},
                {"id": "attendance", "label": "2. Attendance & Roster Roll Call", "visible": True},
                {"id": "summary", "label": "3. Executive Summary", "visible": True},
                {"id": "discussion", "label": "4. Agenda Topics & Discussion Summaries", "visible": True},
                {"id": "decisions", "label": "5. Official Board Decisions", "visible": True},
                {"id": "action_items", "label": "6. Action Items & Accountability Tracker", "visible": True},
                {"id": "signatures", "label": "7. Digital Signatures & Approvals", "visible": True}
            ]
        }
    }
    
    comments = {
        1: [
            {"id": 1, "meeting_id": 1, "user_id": 3, "user_name": "Prof. Rahul (Faculty)", "user_role": "Faculty", "comment": "I have uploaded the syllabus draft template, please review recommendations.", "created_at": datetime.datetime.now().isoformat()}
        ]
    }
    
    notifications = [
        {"id": 1, "user_id": 2, "title": "New Meeting Scheduled", "message": "Annual Fest Budget Planning has been scheduled for May 27th.", "read": False, "created_at": datetime.datetime.now().isoformat()}
    ]

# Helper to verify auth headers
def get_current_user_from_token(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Unauthorized")
    token = authorization.split(" ")[1]
    # Simple search in our memory store
    for user in Store.users.values():
        if f"token_{user['email']}" == token:
            return user
    raise HTTPException(status_code=401, detail="Invalid token")

# --- Schemas ---
class LoginRequest(BaseModel):
    email: str
    password: str

class RegisterRequest(BaseModel):
    name: str
    email: str
    password: str
    role: str

class MeetingCreate(BaseModel):
    title: str
    agenda: str
    date: str
    start_time: str
    venue: str = "Zoom"
    duration: int = 60

class MoMUpdate(BaseModel):
    summary: Optional[str] = None
    agenda_discussion: Optional[List[dict]] = None
    decisions: Optional[List[str]] = None
    action_items: Optional[List[dict]] = None
    faculty_signature: Optional[str] = None
    hod_signature: Optional[str] = None
    principal_signature: Optional[str] = None
    recommendations: Optional[str] = None
    benediction: Optional[str] = None
    template_id: Optional[int] = None
    status: Optional[str] = None

class CommentCreate(BaseModel):
    comment: str

class TemplateCreate(BaseModel):
    name: str
    description: str
    department: str
    committee: str
    sections: List[dict]

# --- HTTP Endpoints ---

@app.get("/")
def read_root():
    return {"message": "Welcome to the MCC VEMS FastAPI processing backend", "status": "online"}

# 1. Auth routes
@app.post("/api/auth/login")
def login(req: LoginRequest):
    for u in Store.users.values():
        if u["email"] == req.email and u["password"] == req.password:
            # Generate a dummy token
            token = f"token_{u['email']}"
            user_data = {
                "id": u["id"],
                "name": u["name"],
                "email": u["email"],
                "role": u["role"]
            }
            return {"token": token, "user": user_data}
    raise HTTPException(status_code=400, detail="Invalid email or password")

@app.post("/api/auth/register")
def register(req: RegisterRequest):
    for u in Store.users.values():
        if u["email"] == req.email:
            raise HTTPException(status_code=400, detail="Email already registered")
    
    new_id = max(Store.users.keys()) + 1
    new_user = {
        "id": new_id,
        "name": req.name,
        "email": req.email,
        "password": req.password,
        "role": req.role,
        "tier": "Free"
    }
    Store.users[new_id] = new_user
    
    token = f"token_{req.email}"
    return {
        "token": token, 
        "user": {"id": new_id, "name": req.name, "email": req.email, "role": req.role}
    }

@app.get("/api/auth/me")
def me(current_user: dict = Depends(get_current_user_from_token)):
    return {"user": {
        "id": current_user["id"],
        "name": current_user["name"],
        "email": current_user["email"],
        "role": current_user["role"],
        "tier": current_user.get("tier", "Free")
    }}

# 2. Meetings routes
@app.get("/api/meetings")
def list_meetings(search: Optional[str] = None, status: Optional[str] = None, pending_signatures: Optional[bool] = None):
    res = list(Store.meetings.values())
    if search:
        res = [m for m in res if search.lower() in m["title"].lower() or search.lower() in m["agenda"].lower()]
    if status:
        res = [m for m in res if m["status"] == status]
    if pending_signatures:
        # Check matching moms
        signed_ids = []
        for meeting_id, mom in Store.moms.items():
            if mom["status"] in ["Pending HOD Approval", "Pending Principal Approval"]:
                signed_ids.append(meeting_id)
        res = [m for m in res if m["id"] in signed_ids]
    return res

@app.get("/api/meetings/{id}")
def get_meeting(id: int):
    if id not in Store.meetings:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    meeting = Store.meetings[id].copy()
    meeting["participants"] = Store.participants.get(id, [])
    # Check if mom exists
    meeting["mom"] = None
    if id in Store.moms:
        meeting["mom"] = {
            "id": Store.moms[id]["id"],
            "status": Store.moms[id]["status"],
            "updated_at": Store.moms[id]["updated_at"]
        }
    return meeting

@app.post("/api/meetings")
def create_meeting(req: MeetingCreate, current_user: dict = Depends(get_current_user_from_token)):
    new_id = max(Store.meetings.keys()) + 1 if Store.meetings else 1
    new_meeting = {
        "id": new_id,
        "title": req.title,
        "agenda": req.agenda,
        "date": req.date,
        "start_time": req.start_time,
        "duration": req.duration,
        "venue": req.venue,
        "status": "Scheduled",
        "created_by": current_user["id"],
        "creator_name": current_user["name"]
    }
    Store.meetings[new_id] = new_meeting
    Store.participants[new_id] = [
        {"zoom_id": f"zoom_{current_user['name'].lower().split(' ')[0]}", "name": current_user["name"], "email": current_user["email"], "attendance_status": "Present", "duration": 0}
    ]
    Store.transcripts[new_id] = []
    
    # Broadcast notification
    notification_id = len(Store.notifications) + 1
    Store.notifications.append({
        "id": notification_id,
        "user_id": current_user["id"],
        "title": f"Meeting '{req.title}' Scheduled",
        "message": f"Successfully scheduled {req.title} for {req.date}.",
        "read": False,
        "created_at": datetime.datetime.now().isoformat()
    })
    
    return new_meeting

@app.put("/api/meetings/{id}")
def update_meeting(id: int, data: dict, current_user: dict = Depends(get_current_user_from_token)):
    if id not in Store.meetings:
        raise HTTPException(status_code=404, detail="Meeting not found")
    meeting = Store.meetings[id]
    for key, val in data.items():
        if key in meeting:
            meeting[key] = val
    return meeting

@app.delete("/api/meetings/{id}")
def delete_meeting(id: int, current_user: dict = Depends(get_current_user_from_token)):
    if id not in Store.meetings:
        raise HTTPException(status_code=404, detail="Meeting not found")
    del Store.meetings[id]
    if id in Store.participants: del Store.participants[id]
    if id in Store.transcripts: del Store.transcripts[id]
    if id in Store.moms: del Store.moms[id]
    if id in Store.comments: del Store.comments[id]
    return {"message": "Meeting successfully deleted"}

@app.post("/api/meetings/{id}/participants")
def sync_participants(id: int, data: dict):
    if id not in Store.meetings:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    participants_list = data.get("participants", [])
    Store.participants[id] = participants_list
    return {"count": len(participants_list)}

@app.get("/api/meetings/{id}/attendance")
def get_attendance(id: int):
    if id not in Store.meetings:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    meeting = Store.meetings[id]
    participants = Store.participants.get(id, [])
    
    total = len(participants)
    present = len([p for p in participants if p["attendance_status"] == "Present"])
    absent = total - present
    rate = (present / total * 100) if total > 0 else 0
    
    return {
        "meeting": {"title": meeting["title"], "date": meeting["date"]},
        "stats": {"total": total, "present": present, "absent": absent, "attendance_rate": round(rate, 1)},
        "attendance": participants
    }

# 3. MoM / Minutes routes
@app.get("/api/mom/{meeting_id}")
def get_mom(meeting_id: int):
    if meeting_id not in Store.meetings:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    # If not existing, create a default blank draft
    if meeting_id not in Store.moms:
        Store.moms[meeting_id] = {
            "id": meeting_id,
            "meeting_id": meeting_id,
            "summary": "AI summary draft will be generated shortly.",
            "agenda_discussion": [],
            "decisions": [],
            "action_items": [],
            "status": "Draft",
            "faculty_signature": None,
            "hod_signature": None,
            "principal_signature": None,
            "recommendations": None,
            "benediction": None,
            "template_id": 1,
            "updated_at": datetime.datetime.now().isoformat(),
            "created_at": datetime.datetime.now().isoformat()
        }
    return Store.moms[meeting_id]

@app.post("/api/mom/{meeting_id}/generate")
def generate_mom(meeting_id: int, current_user: dict = Depends(get_current_user_from_token)):
    if meeting_id not in Store.meetings:
        raise HTTPException(status_code=404, detail="Meeting not found")
    
    meeting = Store.meetings[meeting_id]
    transcript_lines = Store.transcripts.get(meeting_id, [])
    
    # Switch template if custom template exists
    template_name = "Academic Board Template"
    mom_draft = Store.moms.get(meeting_id, {})
    template_id = mom_draft.get("template_id", 1)
    if template_id in Store.templates:
        template_name = Store.templates[template_id]["name"]
        
    ai_result = AIProcessor.generate_mom(
        title=meeting["title"],
        agenda=meeting["agenda"],
        transcript_lines=transcript_lines,
        template_name=template_name
    )
    
    updated_mom = {
        "id": meeting_id,
        "meeting_id": meeting_id,
        "summary": ai_result["summary"],
        "agenda_discussion": ai_result["agenda_discussion"],
        "decisions": ai_result["decisions"],
        "action_items": ai_result["action_items"],
        "status": "Draft",
        "faculty_signature": mom_draft.get("faculty_signature"),
        "hod_signature": mom_draft.get("hod_signature"),
        "principal_signature": mom_draft.get("principal_signature"),
        "recommendations": ai_result["recommendations"],
        "benediction": ai_result["benediction"],
        "template_id": template_id,
        "updated_at": datetime.datetime.now().isoformat(),
        "created_at": mom_draft.get("created_at", datetime.datetime.now().isoformat())
    }
    Store.moms[meeting_id] = updated_mom
    return updated_mom

@app.put("/api/mom/{meeting_id}")
def update_mom(meeting_id: int, req: MoMUpdate, current_user: dict = Depends(get_current_user_from_token)):
    if meeting_id not in Store.moms:
        raise HTTPException(status_code=404, detail="MoM draft not found")
    
    mom = Store.moms[meeting_id]
    update_data = req.dict(exclude_unset=True)
    
    for key, val in update_data.items():
        mom[key] = val
        
    mom["updated_at"] = datetime.datetime.now().isoformat()
    Store.moms[meeting_id] = mom
    return mom

@app.get("/api/mom/{meeting_id}/transcript")
def get_transcript(meeting_id: int):
    return Store.transcripts.get(meeting_id, [])

@app.post("/api/mom/{meeting_id}/transcript")
def add_transcript_line(meeting_id: int, data: dict):
    lines = Store.transcripts.get(meeting_id, [])
    new_id = len(lines) + 200
    new_line = {
        "id": new_id,
        "meeting_id": meeting_id,
        "speaker_name": data.get("speaker_name", "Unknown Speaker"),
        "speaker_zoom_id": data.get("speaker_zoom_id", "zoom_user"),
        "text": data.get("text", ""),
        "relative_time": data.get("relative_time", "00:00:00")
    }
    lines.append(new_line)
    Store.transcripts[meeting_id] = lines
    return new_line

@app.put("/api/mom/{meeting_id}/transcript/{line_id}")
def edit_transcript_line(meeting_id: int, line_id: int, data: dict):
    lines = Store.transcripts.get(meeting_id, [])
    for line in lines:
        if line["id"] == line_id:
            if "speaker_name" in data:
                # If speaker name changes, update speaker zoom_id correspondingly
                line["speaker_name"] = data["speaker_name"]
                line["speaker_zoom_id"] = f"zoom_{data['speaker_name'].lower().replace(' ', '_')}"
            if "text" in data:
                line["text"] = data["text"]
            return line
    raise HTTPException(status_code=404, detail="Line not found")

@app.get("/api/mom/{meeting_id}/comments")
def get_comments(meeting_id: int):
    return Store.comments.get(meeting_id, [])

@app.post("/api/mom/{meeting_id}/comments")
def add_comment(meeting_id: int, req: CommentCreate, current_user: dict = Depends(get_current_user_from_token)):
    comments_list = Store.comments.get(meeting_id, [])
    new_id = len(comments_list) + 1
    new_comment = {
        "id": new_id,
        "meeting_id": meeting_id,
        "user_id": current_user["id"],
        "user_name": current_user["name"],
        "user_role": current_user["role"],
        "comment": req.comment,
        "created_at": datetime.datetime.now().isoformat()
    }
    comments_list.append(new_comment)
    Store.comments[meeting_id] = comments_list
    return new_comment

@app.put("/api/mom/{meeting_id}/action-items/{item_id}")
def update_action_item_status(meeting_id: int, item_id: str, data: dict):
    if meeting_id not in Store.moms:
        raise HTTPException(status_code=404, detail="MoM not found")
    mom = Store.moms[meeting_id]
    for item in mom["action_items"]:
        if item["id"] == item_id:
            item["status"] = data.get("status", item["status"])
            break
    mom["updated_at"] = datetime.datetime.now().isoformat()
    return mom

# 4. Templates routes
@app.get("/api/templates")
def list_templates():
    return list(Store.templates.values())

@app.get("/api/templates/{id}")
def get_template(id: int):
    if id not in Store.templates:
        raise HTTPException(status_code=404, detail="Template not found")
    return Store.templates[id]

@app.post("/api/templates")
def create_template(req: TemplateCreate, current_user: dict = Depends(get_current_user_from_token)):
    new_id = max(Store.templates.keys()) + 1 if Store.templates else 1
    new_template = {
        "id": new_id,
        "name": req.name,
        "description": req.description,
        "department": req.department,
        "committee": req.committee,
        "sections": req.sections,
        "created_by": current_user["id"],
        "created_at": datetime.datetime.now().isoformat()
    }
    Store.templates[new_id] = new_template
    return new_template

@app.put("/api/templates/{id}")
def update_template(id: int, req: TemplateCreate, current_user: dict = Depends(get_current_user_from_token)):
    if id not in Store.templates:
        raise HTTPException(status_code=404, detail="Template not found")
    t = Store.templates[id]
    t["name"] = req.name
    t["description"] = req.description
    t["department"] = req.department
    t["committee"] = req.committee
    t["sections"] = req.sections
    return t

@app.delete("/api/templates/{id}")
def delete_template(id: int, current_user: dict = Depends(get_current_user_from_token)):
    if id not in Store.templates:
        raise HTTPException(status_code=404, detail="Template not found")
    del Store.templates[id]
    return {"message": "Template successfully deleted"}

# 5. Notifications routes
@app.get("/api/notifications")
def list_notifications():
    return Store.notifications

@app.put("/api/notifications/{id}/read")
def mark_read(id: int):
    for n in Store.notifications:
        if n["id"] == id:
            n["read"] = True
            return {"message": "Notification marked read"}
    raise HTTPException(status_code=404, detail="Notification not found")

@app.put("/api/notifications/read-all")
def mark_all_read():
    for n in Store.notifications:
        n["read"] = True
    return {"message": "All notifications marked read"}


# --- WebSocket live transcript upgrade endpoint ---
@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket, meetingId: int):
    await manager.connect(websocket, meetingId)
    
    # Broadcast current attendee lists
    attendees = Store.participants.get(meetingId, [])
    await manager.broadcast_to_meeting(meetingId, {
        "type": "participants_roster",
        "participants": attendees
    })
    
    try:
        while True:
            # Expecting commands from client: start_recording, stop_recording
            data_text = await websocket.receive_text()
            data = json.loads(data_text)
            
            if data.type == "join":
                user = data.get("user", {})
                # Add if not exists
                exists = False
                for p in attendees:
                    if p["zoom_id"] == user.get("zoom_id"):
                        p["attendance_status"] = "Present"
                        p["join_time"] = datetime.datetime.now().strftime("%I:%M %p")
                        exists = True
                        break
                if not exists:
                    attendees.append({
                        "zoom_id": user.get("zoom_id", "zoom_sim"),
                        "name": user.get("name", "Simulated User"),
                        "email": user.get("email", ""),
                        "attendance_status": "Present",
                        "duration": 0,
                        "join_time": datetime.datetime.now().strftime("%I:%M %p")
                    })
                Store.participants[meetingId] = attendees
                await manager.broadcast_to_meeting(meetingId, {
                    "type": "participant_joined",
                    "user": user
                })
                
            elif data.get("type") == "start_recording":
                # Mark meeting status to Live
                if meetingId in Store.meetings:
                    Store.meetings[meetingId]["status"] = "Live"
                manager.start_simulation(meetingId, attendees)
                
            elif data.get("type") == "stop_recording":
                # Stop simulation
                manager.stop_simulation(meetingId)
                if meetingId in Store.meetings:
                    Store.meetings[meetingId]["status"] = "Completed"
                await manager.broadcast_to_meeting(meetingId, {
                    "type": "status_changed",
                    "status": "Completed"
                })
                await manager.broadcast_to_meeting(meetingId, {
                    "type": "simulation_finished"
                })
                
            elif data.get("type") == "transcript_line_manual":
                lines = Store.transcripts.get(meetingId, [])
                new_id = len(lines) + 200
                new_line = {
                    "id": new_id,
                    "meeting_id": meetingId,
                    "speaker_name": data.get("speaker_name", "User Note"),
                    "speaker_zoom_id": data.get("speaker_zoom_id", "zoom_note"),
                    "text": data.get("text", ""),
                    "relative_time": data.get("relative_time", "00:00"),
                    "confidence": 1.0,
                    "sentiment": "Neutral"
                }
                lines.append(new_line)
                Store.transcripts[meetingId] = lines
                await manager.broadcast_to_meeting(meetingId, {
                    "type": "transcript_line",
                    "line": new_line
                })
                
    except WebSocketDisconnect:
        manager.disconnect(websocket, meetingId)
    except Exception as e:
        print(f"WS error: {e}")
        manager.disconnect(websocket, meetingId)
