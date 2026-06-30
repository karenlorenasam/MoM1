import json
import asyncio
from typing import Dict, List, Set, Any
from fastapi import WebSocket

class ConnectionManager:
    def __init__(self):
        # meeting_id -> set of websockets
        self.active_connections: Dict[int, Set[WebSocket]] = {}
        # meeting_id -> task (running simulation)
        self.simulation_tasks: Dict[int, asyncio.Task] = {}

    async def connect(self, websocket: WebSocket, meeting_id: int):
        await websocket.accept()
        if meeting_id not in self.active_connections:
            self.active_connections[meeting_id] = set()
        self.active_connections[meeting_id].add(websocket)

    def disconnect(self, websocket: WebSocket, meeting_id: int):
        if meeting_id in self.active_connections:
            self.active_connections[meeting_id].discard(websocket)
            if not self.active_connections[meeting_id]:
                del self.active_connections[meeting_id]
                # Stop simulation if no listeners are left
                self.stop_simulation(meeting_id)

    async def send_personal_message(self, message: dict, websocket: WebSocket):
        await websocket.send_text(json.dumps(message))

    async def broadcast_to_meeting(self, meeting_id: int, message: dict):
        if meeting_id in self.active_connections:
            disconnected_sockets = set()
            for connection in self.active_connections[meeting_id]:
                try:
                    await connection.send_text(json.dumps(message))
                except Exception:
                    disconnected_sockets.add(connection)
            
            for ws in disconnected_sockets:
                self.disconnect(ws, meeting_id)

    def start_simulation(self, meeting_id: int, participants: List[Dict[str, Any]]):
        self.stop_simulation(meeting_id)
        task = asyncio.create_task(self._run_simulation(meeting_id, participants))
        self.simulation_tasks[meeting_id] = task

    def stop_simulation(self, meeting_id: int):
        if meeting_id in self.simulation_tasks:
            self.simulation_tasks[meeting_id].cancel()
            del self.simulation_tasks[meeting_id]

    async def _run_simulation(self, meeting_id: int, participants: List[Dict[str, Any]]):
        dialogues = [
            ("Joyce (HOD)", "Welcome everyone to our faculty meeting session today. Let's align on our deliverables."),
            ("Rahul (Faculty)", "Thanks, Joyce. I've been refining the AI transcription websocket pipelines. They are running efficiently."),
            ("Committee Member", "Perfect! I will compile the Figma designs and send them over by Friday."),
            ("Joyce (HOD)", "Great, let's make sure that's a Todo. Rahul, can you integrate the Deepgram diarization tags as well?"),
            ("Rahul (Faculty)", "Yes, I'll sync with deepgram and whisper fallback configurations by next Monday."),
            ("Committee Member", "Awesome. The budget report is ready for HOD signature as well."),
            ("Joyce (HOD)", "Excellent work. Let's conclude this session and generate the draft Minutes of Meeting.")
        ]
        
        try:
            # Broadcast status change to Live
            await self.broadcast_to_meeting(meeting_id, {
                "type": "status_changed",
                "status": "Live"
            })
            
            # Walk through dialogues
            for index, (speaker, text) in enumerate(dialogues):
                await asyncio.sleep(4)  # wait between dialogue turns
                
                # Calculate relative offset
                mins = (index * 4) // 60
                secs = (index * 4) % 60
                rel_time = f"{mins:02d}:{secs:02d}"
                
                # Calculate diarization confidence (between 90% and 98%)
                confidence = 0.90 + (index * 0.01) % 0.09
                
                payload = {
                    "type": "transcript_line",
                    "line": {
                        "id": index + 100,
                        "meeting_id": meeting_id,
                        "speaker_name": speaker,
                        "speaker_zoom_id": f"zoom_{speaker.lower().replace(' ', '_')}",
                        "text": text,
                        "relative_time": rel_time,
                        "confidence": round(confidence, 2),
                        "sentiment": "Positive" if "perfect" in text or "excellent" in text or "great" in text else "Neutral",
                    }
                }
                await self.broadcast_to_meeting(meeting_id, payload)
                
            # Simulation completed
            await asyncio.sleep(2)
            await self.broadcast_to_meeting(meeting_id, {
                "type": "status_changed",
                "status": "Completed"
            })
            await self.broadcast_to_meeting(meeting_id, {
                "type": "simulation_finished"
            })
            
        except asyncio.CancelledError:
            pass  # Simulation stopped manually
        except Exception as e:
            print(f"Error in websocket simulation: {e}")

manager = ConnectionManager()
