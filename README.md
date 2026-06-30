# AI Meeting Minutes (MoM) Automation System

The AI Meeting Minutes (MoM) Automation System is an advanced full-stack platform designed to automate, customize, and manage institutional meeting minutes workflows.

---

## What the Project Does

1. **Intelligent Minutes of Meeting (MoM) Compilation**
   - Transcribes uploaded meeting audio recordings and text dialogues.
   - Leverages AI integrations (OpenAI/GPT models via OpenRouter) to automatically generate structured MoM drafts including Executive Summaries, Agenda-wise discussions, Decisions, and Action Items.

2. **Collaborative Workspace & Editor**
   - Provides a split-panel editor showing side-by-side meeting transcripts and editable MoM sections.
   - Allows organizers to dynamically re-map speaker identification placeholders (e.g., *Speaker 1* to *Dr. Joyce*) across the entire document.

3. **Dynamic Layout & Style Templates**
   - Customizes visible page sections, headers, and department schemas using dynamic templates.
   - Formats exported documents (PDF and Microsoft Word .docx) to match standard institutional layout styling (such as Times New Roman academic templates).

4. **Multi-Role Approval Workflows**
   - Orchestrates digital approval pipelines to securely transition minutes through status states:
     $$\text{Draft} \longrightarrow \text{Pending HOD Approval} \longrightarrow \text{Approved}$$
   - Enables organizers, department heads, and board members to review draft comments and register digital sign-offs.

5. **SMTP Email Broadcasting & Document Exporting**
   - Exports minutes instantly as clean, professional academic-grade PDF and Word (.docx) documents, omitting blank or un-discussed sections.
   - Features an integrated Nodemailer service to email completed minutes and attachments directly to meeting attendees.

6. **Role-Based Access Constraints**
   - Restricts sensitive settings (such as AI API Key configuration) to authorized College Administrators while exposing tailored dashboards for Organizers and Participants.
