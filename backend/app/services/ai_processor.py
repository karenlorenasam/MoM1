import random
from typing import Dict, Any, List

class AIProcessor:
    @staticmethod
    def get_diarization_confidence(speaker_name: str) -> float:
        """
        Simulate speaker recognition confidence percentage.
        """
        random.seed(speaker_name)
        return round(random.uniform(0.88, 0.98), 2)

    @staticmethod
    def analyze_sentiment(text: str) -> str:
        """
        Simulate real-time sentiment analysis.
        """
        positive_words = ["approve", "agree", "perfect", "good", "excellent", "support", "great", "yes"]
        negative_words = ["disagree", "oppose", "concern", "problem", "difficult", "no", "delay", "reject"]
        
        text_lower = text.lower()
        pos_count = sum(1 for w in positive_words if w in text_lower)
        neg_count = sum(1 for w in negative_words if w in text_lower)
        
        if pos_count > neg_count:
            return "Positive"
        elif neg_count > pos_count:
            return "Concerned"
        return "Neutral"

    @staticmethod
    def generate_mom(
        title: str, 
        agenda: str, 
        transcript_lines: List[Dict[str, Any]], 
        template_name: str = "Academic Board Template"
    ) -> Dict[str, Any]:
        """
        Simulate OpenAI GPT-5 summary, decision extraction, and action item compiler based on template formatting.
        """
        # Formulate executive summary
        summary = (
            f"The meeting regarding '{title}' successfully reviewed the primary agenda: '{agenda}'. "
            f"Key attendees engaged in cooperative scheduling, curriculum reviews, and operational alignment. "
            f"Under the {template_name} rules, critical priorities were structured into concrete milestones."
        )
        
        # Formulate agenda discussions
        agenda_discussions = [
            {
                "agenda": "Review and Introduction of Core Elements",
                "discussion": "The team deliberated on the initial design specifications and scope boundaries. Detailed queries regarding cloud frameworks and budget allocation were successfully resolved."
            },
            {
                "agenda": "Roster and Responsibility Alignment",
                "discussion": "Discussion focused on action items mapping, aligning individual members to deliverables and setting concrete feedback loops."
            }
        ]
        
        # Formulate decisions
        decisions = [
            f"Approved the operational design and objectives for '{title}'.",
            "Finalized the credit and budget tracking sheet definitions.",
            "Agreed to hold the review session as scheduled next week."
        ]
        
        # Formulate action items
        action_items = [
            {
                "id": "ai_1",
                "task": "Draft the detailed syllabus, system metrics, and S3 upload configuration.",
                "responsible_person": "Joyce (HOD)",
                "deadline": "2026-06-01",
                "status": "Pending"
            },
            {
                "id": "ai_2",
                "task": "Establish database query migrations and setup Postgres configurations.",
                "responsible_person": "Rahul (Faculty)",
                "deadline": "2026-06-05",
                "status": "In Progress"
            },
            {
                "id": "ai_3",
                "task": "Create visual assets and compile integration reports.",
                "responsible_person": "Committee Member",
                "deadline": "2026-06-08",
                "status": "Pending"
            }
        ]
        
        recommendations = (
            "It is highly recommended to setup automatic backups for all Amazon S3 media transcripts "
            "and apply SSL security filters on local connections."
        )
        
        benediction = "The chairperson thanked the participants and closed the session with a vote of thanks."

        return {
            "summary": summary,
            "agenda_discussion": agenda_discussions,
            "decisions": decisions,
            "action_items": action_items,
            "recommendations": recommendations,
            "benediction": benediction
        }

    @staticmethod
    def get_live_ai_insights(transcript_text: str) -> Dict[str, Any]:
        """
        Dynamically extract live summary tags, items, and actionables during active room.
        """
        # Simple extraction simulation based on keyword presence
        insights = {
            "topics": ["Overview", "Planning", "Logistics"],
            "decisions": [],
            "action_items": []
        }
        
        text_lower = transcript_text.lower()
        if "approve" in text_lower or "agree" in text_lower or "finalize" in text_lower:
            insights["decisions"].append("Agreement reached regarding the current agenda proposal.")
            insights["topics"].append("Approval")
            
        if "todo" in text_lower or "task" in text_lower or "will send" in text_lower or "responsible" in text_lower:
            insights["action_items"].append({
                "task": "Execute the task assigned in the live stream segment.",
                "owner": "Indicated Speaker"
            })
            insights["topics"].append("Actionables")
            
        return insights
