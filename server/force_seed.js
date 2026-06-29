const db = require('./config/db');

const forceSeedData = async () => {
  try {
    console.log('🔄 Connecting and initializing database...');
    await db.initDb();

    console.log('🗑️ Clearing existing database tables...');
    await db.query('DELETE FROM action_items');
    await db.query('DELETE FROM mom_comments');
    await db.query('DELETE FROM minutes_of_meeting');
    await db.query('DELETE FROM generated_minutes');
    await db.query('DELETE FROM agenda_items');
    await db.query('DELETE FROM transcripts');
    await db.query('DELETE FROM recordings');
    await db.query('DELETE FROM meeting_notes');
    await db.query('DELETE FROM participants');
    await db.query('DELETE FROM meetings');

    // Get Department (CS is typically 2, Administration is 1)
    const csDeptRes = await db.query("SELECT id FROM departments WHERE name = 'Computer Science'");
    const csDeptId = csDeptRes.rows[0]?.id || 2;

    // Get HOD User (User 2)
    const hodRes = await db.query("SELECT id FROM users WHERE email = 'organizer@college.edu'");
    const hodId = hodRes.rows[0]?.id || 2;

    // Get Faculty User (User 3)
    const facultyRes = await db.query("SELECT id FROM users WHERE email = 'participant@college.edu'");
    const facultyId = facultyRes.rows[0]?.id || 3;

    // Get Joyce Member User (User 4)
    const memberRes = await db.query("SELECT id FROM users WHERE email = 'joyce@gmail.com'");
    const memberId = memberRes.rows[0]?.id || 4;

    const defaultSections = JSON.stringify([
      { id: 'header', label: 'College Header', visible: true },
      { id: 'agenda', label: 'Agenda Discussion', visible: true },
      { id: 'decisions', label: 'Decisions List', visible: true },
      { id: 'actions', label: 'Action Items Tracker', visible: true },
      { id: 'signatures', label: 'Signatures Block', visible: true }
    ]);

    // ==========================================
    // MEETING 1: Curriculum Electives Planning Board (Completed Yesterday)
    // ==========================================
    console.log('Seeding Meeting 1: Board of Studies Curriculum Review...');
    const date1 = new Date();
    date1.setDate(date1.getDate() - 1);
    const dateString1 = date1.toISOString().split('T')[0];

    const m1Result = await db.query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'Board of Studies Curriculum Review',
        csDeptId,
        dateString1,
        '10:30 AM',
        'Zoom Room A',
        hodId,
        'Review sixth-semester Computer Science electives; Discuss introduction of Cloud Computing & Kubernetes; Review credit allocation for laboratory courses.',
        'Completed'
      ]
    );
    const m1Id = m1Result.insertId;

    // Agenda Items
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m1Id, 'Cloud Elective Course Proposal', 'Discussion on containerization and Cloud syllabus.'
    ]);
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m1Id, 'Credit Allocation Structure', 'Resolve credit allocations for laboratory exercises.'
    ]);

    // Participants
    const m1Participants = [
      { userId: hodId, zoomId: 'zoom_p_hod', name: 'Dr. Joyce (HOD)', email: 'organizer@college.edu', duration: 45, isHost: 1, status: 'Present', speaking: 120 },
      { userId: facultyId, zoomId: 'zoom_p_faculty', name: 'Prof. Rahul (Faculty)', email: 'participant@college.edu', duration: 43, isHost: 0, status: 'Present', speaking: 240 },
      { userId: memberId, zoomId: 'zoom_p_member', name: 'Joyce Member', email: 'joyce@gmail.com', duration: 40, isHost: 0, status: 'Present', speaking: 80 },
      { userId: null, zoomId: 'zoom_p_external', name: 'Dr. Sarah (External Expert)', email: 'sarah.ext@univ.edu', duration: 35, isHost: 0, status: 'Present', speaking: 95 },
      { userId: null, zoomId: 'zoom_p_amit', name: 'Prof. Amit (Faculty)', email: 'amit@college.edu', duration: 0, isHost: 0, status: 'Absent', speaking: 0 }
    ];
    for (const p of m1Participants) {
      await db.query(
        `INSERT INTO participants (meeting_id, user_id, zoom_id, name, email, duration, is_host, attendance_status, speaking_duration)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m1Id, p.userId, p.zoomId, p.name, p.email, p.duration, p.isHost, p.status, p.speaking]
      );
    }

    // Transcripts
    const m1Transcripts = [
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '10:30 AM', relative: '00:00:10', text: 'Welcome board members. Let us begin our curriculum review session for the Computer Science department. Today we want to focus on sixth-semester electives.' },
      { speakerId: facultyId, name: 'Prof. Rahul (Faculty)', zoomId: 'zoom_p_faculty', time: '10:31 AM', relative: '00:01:05', text: 'Thank you, Dr. Joyce. I propose introducing a new course on Cloud Computing and Kubernetes. Containerization is highly requested by our industry recruiters.' },
      { speakerId: null, name: 'Dr. Sarah (External Expert)', zoomId: 'zoom_p_external', time: '10:32 AM', relative: '00:02:15', text: 'I support this proposal. However, we must ensure it is not purely theoretical. Students need hands-on laboratory exercises with cloud platforms.' },
      { speakerId: memberId, name: 'Joyce Member', zoomId: 'zoom_p_member', time: '10:33 AM', relative: '00:03:40', text: 'Agreed. If we make it a lab-oriented elective, what should the credits breakdown look like? Can we do 3 credits for theory and 1 credit for lab sessions?' },
      { speakerId: facultyId, name: 'Prof. Rahul (Faculty)', zoomId: 'zoom_p_faculty', time: '10:35 AM', relative: '00:05:00', text: 'A 3-1 credits breakdown fits the department structure perfectly. I can draft the course topics and outline the lab experiments.' },
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '10:36 AM', relative: '00:06:30', text: 'Excellent. Let us finalize this. Rahul, please design the complete course syllabus and lab manual contents. We need to submit it by next Monday.' },
      { speakerId: facultyId, name: 'Prof. Rahul (Faculty)', zoomId: 'zoom_p_faculty', time: '10:37 AM', relative: '00:07:45', text: 'Sure, I will draft the syllabus outline and email the document to the committee by next Monday.' },
      { speakerId: memberId, name: 'Joyce Member', zoomId: 'zoom_p_member', time: '10:38 AM', relative: '00:08:50', text: 'I will prepare the comparative credits analysis of other colleges for the board report.' },
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '10:40 AM', relative: '00:10:15', text: 'Thank you, Joyce. Let us confirm the decision. The cloud elective is approved for sixth-semester students. We will convene next week for final sign-off.' }
    ];
    for (const t of m1Transcripts) {
      await db.query(
        `INSERT INTO transcripts (meeting_id, speaker_id, speaker_name, speaker_zoom_id, text, timestamp, relative_time)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [m1Id, t.speakerId, t.name, t.zoomId, t.text, t.time, t.relative]
      );
    }

    // MoM details
    const m1Summary = 'The curriculum review committee met to evaluate updates for the Computer Science syllabus. The principal decision taken was to introduce a new elective on Cloud Computing & Kubernetes for sixth-semester students. The course will feature a combined lecture and practical laboratory format to boost practical skillsets.';
    const m1Agendas = [
      { agenda: 'Cloud Elective Course Proposal', discussion: 'Prof. Rahul proposed introducing a Cloud Computing & Kubernetes elective. Dr. Sarah supported, highlighting the need for extensive lab work.' },
      { agenda: 'Credit Allocation Structure', discussion: 'The committee agreed on a 3-credit theory and 1-credit practical lab structure.' }
    ];
    const m1Decisions = [
      'Approved the introduction of Cloud Computing & Kubernetes elective course.',
      'Approved the 3-1 credit allocation model for the new elective.'
    ];
    const m1ActionItems = [
      { id: 'item_1_1', task: 'Design course syllabus outline and draft lab manual exercises.', responsible_person: 'Prof. Rahul (Faculty)', deadline: 'By next Monday', status: 'Pending' },
      { id: 'item_1_2', task: 'Prepare credit comparison index sheet across autonomous institutes.', responsible_person: 'Joyce Member', deadline: 'Next Wednesday', status: 'In Progress' }
    ];

    await db.query(
      `INSERT INTO minutes_of_meeting (meeting_id, summary, agenda_discussion, decisions, action_items, status, faculty_signature, hod_signature, principal_signature, recommendations, benediction, template_id, sections)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m1Id,
        m1Summary,
        JSON.stringify(m1Agendas),
        JSON.stringify(m1Decisions),
        JSON.stringify(m1ActionItems),
        'Approved',
        'Prof. Rahul (Faculty) - Signed via App',
        'Dr. Joyce (HOD) - Approved',
        null,
        'It is recommended to allocate a cloud sandbox environment budget of $200 per student for containerization labs.',
        'The curriculum committee meeting concluded with a short thanksgiving prayer led by Prof. Rahul.',
        1,
        defaultSections
      ]
    );

    // Action Items Table Seeding
    await db.query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [m1Id, 'Design course syllabus outline and draft lab manual exercises.', facultyId, 'Next Monday', 'High', 'Pending']
    );
    await db.query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [m1Id, 'Prepare credit comparison index sheet across autonomous institutes.', memberId, 'Next Wednesday', 'Medium', 'In Progress']
    );

    // Generated Minutes
    await db.query(
      `INSERT INTO generated_minutes (meeting_id, title, date, time, venue, summary, decisions, next_meeting_date, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [m1Id, 'Board of Studies Curriculum Review', dateString1, '10:30 AM', 'Zoom Room A', m1Summary, JSON.stringify(m1Decisions), new Date(Date.now() + 7*24*3600*1000).toISOString().split('T')[0], 'Approved']
    );


    // ==========================================
    // MEETING 2: AI Lab Infrastructure & GPU Procurement (Completed Today)
    // ==========================================
    console.log('Seeding Meeting 2: AI Lab Infrastructure & GPU Procurement...');
    const dateString2 = new Date().toISOString().split('T')[0];

    const m2Result = await db.query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'AI Lab Infrastructure & GPU Procurement',
        csDeptId,
        dateString2,
        '02:00 PM',
        'Conference Room B',
        hodId,
        'Procuring high-end GPU servers for LLM training; Budget allocation for local hardware vs Cloud compute; Data storage configuration.',
        'Completed'
      ]
    );
    const m2Id = m2Result.insertId;

    // Agenda Items
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m2Id, 'GPU Server Procurement', 'Analyzing requirements for NVIDIA H100 local systems.'
    ]);
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m2Id, 'Cloud Compute vs Hardware Budget', 'Reviewing cost differences between local purchases and cloud credits.'
    ]);
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m2Id, 'Data Storage Cluster', 'Estimating costs for a high-availability local storage array.'
    ]);

    // Participants
    const m2Participants = [
      { userId: hodId, zoomId: 'zoom_p_hod', name: 'Dr. Joyce (HOD)', email: 'organizer@college.edu', duration: 60, isHost: 1, status: 'Present', speaking: 180 },
      { userId: facultyId, zoomId: 'zoom_p_faculty', name: 'Prof. Rahul (Faculty)', email: 'participant@college.edu', duration: 58, isHost: 0, status: 'Present', speaking: 290 },
      { userId: memberId, zoomId: 'zoom_p_member', name: 'Joyce Member', email: 'joyce@gmail.com', duration: 55, isHost: 0, status: 'Present', speaking: 90 },
      { userId: null, zoomId: 'zoom_p_external', name: 'Dr. Sarah (External Expert)', email: 'sarah.ext@univ.edu', duration: 40, isHost: 0, status: 'Present', speaking: 75 }
    ];
    for (const p of m2Participants) {
      await db.query(
        `INSERT INTO participants (meeting_id, user_id, zoom_id, name, email, duration, is_host, attendance_status, speaking_duration)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m2Id, p.userId, p.zoomId, p.name, p.email, p.duration, p.isHost, p.status, p.speaking]
      );
    }

    // Transcripts
    const m2Transcripts = [
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '02:00 PM', relative: '00:00:10', text: "Welcome everyone. Today we are planning the AI Research Lab infrastructure budget. Let's decide on the GPU servers." },
      { speakerId: facultyId, name: 'Prof. Rahul (Faculty)', zoomId: 'zoom_p_faculty', time: '02:02 PM', relative: '00:02:05', text: 'We urgently need at least two NVIDIA H100 GPU servers for our LLM fine-tuning and computer vision research.' },
      { speakerId: null, name: 'Dr. Sarah (External Expert)', zoomId: 'zoom_p_external', time: '02:05 PM', relative: '00:05:15', text: 'I agree we need H100s, but the power and cooling requirements are substantial. We should check if our server room can handle the thermal load.' },
      { speakerId: memberId, name: 'Joyce Member', zoomId: 'zoom_p_member', time: '02:08 PM', relative: '00:08:40', text: 'Also, our budget limit from the Dean is $80,000. H100 servers cost around $35,000 each. Buying two might consume almost the entire budget, leaving nothing for cloud or storage.' },
      { speakerId: facultyId, name: 'Prof. Rahul (Faculty)', zoomId: 'zoom_p_faculty', time: '02:10 PM', relative: '00:10:20', text: 'We can buy one local GPU server for $35,000 and allocate $25,000 for AWS cloud credits. This hybrid setup will give us both local playground and scalable cloud resources.' },
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '02:12 PM', relative: '00:12:15', text: 'That hybrid approach is very practical. What about storage for datasets?' },
      { speakerId: facultyId, name: 'Prof. Rahul (Faculty)', zoomId: 'zoom_p_faculty', time: '02:14 PM', relative: '00:14:40', text: 'A 50TB storage cluster can be set up locally using internal department funds for about $10,000.' },
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '02:17 PM', relative: '00:17:10', text: "Great. So we'll allocate $35k for the GPU server, $25k for cloud credits, and $10k for local storage. This is well within our $80k budget." }
    ];
    for (const t of m2Transcripts) {
      await db.query(
        `INSERT INTO transcripts (meeting_id, speaker_id, speaker_name, speaker_zoom_id, text, timestamp, relative_time)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [m2Id, t.speakerId, t.name, t.zoomId, t.text, t.time, t.relative]
      );
    }

    // MoM details
    const m2Summary = 'The committee finalized the budget layout for the AI Research Lab. A hybrid approach was approved: procurement of one physical dual-GPU server (NVIDIA H100) and $25,000 allocation for cloud compute credits. Local storage will be scaled by 50TB.';
    const m2Agendas = [
      { agenda: 'GPU Server Procurement', discussion: 'Prof. Rahul highlighted the urgency of NVIDIA H100 servers. Dr. Sarah raised thermal and cooling considerations. The committee decided to start with one local server.' },
      { agenda: 'Cloud Compute vs Hardware Budget', discussion: 'A hybrid budget model was proposed and agreed upon: $35,000 for physical hardware and $25,000 for AWS cloud credits.' },
      { agenda: 'Data Storage', discussion: 'Approved a local 50TB storage cluster using department funds of $10,000.' }
    ];
    const m2Decisions = [
      'Procure one local server equipped with dual NVIDIA H100 GPUs ($35,000 budget).',
      'Allocate $25,000 for AWS Cloud compute credits.',
      'Set up a local 50TB storage cluster using internal funds ($10,000 budget).'
    ];
    const m2ActionItems = [
      { id: 'item_2_1', task: 'Request hardware quotes from certified vendors.', responsible_person: 'Prof. Rahul (Faculty)', deadline: 'By next Friday', status: 'Pending' },
      { id: 'item_2_2', task: 'Check server room electrical and cooling capacity.', responsible_person: 'Joyce Member', deadline: 'By June 5th', status: 'Pending' }
    ];

    await db.query(
      `INSERT INTO minutes_of_meeting (meeting_id, summary, agenda_discussion, decisions, action_items, status, faculty_signature, hod_signature, principal_signature, recommendations, benediction, template_id, sections)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m2Id,
        m2Summary,
        JSON.stringify(m2Agendas),
        JSON.stringify(m2Decisions),
        JSON.stringify(m2ActionItems),
        'Draft',
        'Prof. Rahul (Faculty) - Submitted Draft',
        null,
        null,
        'Ensure that the server room is upgraded with dedicated precision air conditioning before hardware delivery.',
        'Meeting adjourned with HOD thanking the external expert for her technical guidance.',
        1,
        defaultSections
      ]
    );

    // Action Items Table
    await db.query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [m2Id, 'Request hardware quotes from certified vendors.', facultyId, 'By next Friday', 'High', 'Pending']
    );
    await db.query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [m2Id, 'Check server room electrical and cooling capacity.', memberId, 'By June 5th', 'Medium', 'Pending']
    );


    // ==========================================
    // MEETING 3: Quarterly Placement & Industry Alignment (Completed 3 days ago)
    // ==========================================
    console.log('Seeding Meeting 3: Quarterly Placement & Industry Alignment...');
    const date3 = new Date();
    date3.setDate(date3.getDate() - 3);
    const dateString3 = date3.toISOString().split('T')[0];

    const m3Result = await db.query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'Quarterly Placement & Industry Alignment',
        csDeptId,
        dateString3,
        '03:00 PM',
        'Placement Cell Conference Room',
        hodId,
        'Placements statistics for current batch; Coding and system design bootcamps; Corporate guest lectures schedule.',
        'Completed'
      ]
    );
    const m3Id = m3Result.insertId;

    // Agenda Items
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m3Id, 'Placement Stats', 'Evaluating hiring statistics for the final year class.'
    ]);
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m3Id, 'Intensive Bootcamp', 'Arranging deep-dive coding practice for remaining students.'
    ]);

    // Participants
    const m3Participants = [
      { userId: hodId, zoomId: 'zoom_p_hod', name: 'Dr. Joyce (HOD)', email: 'organizer@college.edu', duration: 50, isHost: 1, status: 'Present', speaking: 110 },
      { userId: facultyId, zoomId: 'zoom_p_faculty', name: 'Prof. Rahul (Faculty)', email: 'participant@college.edu', duration: 50, isHost: 0, status: 'Present', speaking: 150 },
      { userId: memberId, zoomId: 'zoom_p_member', name: 'Joyce Member', email: 'joyce@gmail.com', duration: 48, isHost: 0, status: 'Present', speaking: 70 }
    ];
    for (const p of m3Participants) {
      await db.query(
        `INSERT INTO participants (meeting_id, user_id, zoom_id, name, email, duration, is_host, attendance_status, speaking_duration)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m3Id, p.userId, p.zoomId, p.name, p.email, p.duration, p.isHost, p.status, p.speaking]
      );
    }

    // Transcripts
    const m3Transcripts = [
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '03:00 PM', relative: '00:00:10', text: "Let's review the quarterly placement numbers. Currently, 78% of our Computer Science seniors are placed." },
      { speakerId: memberId, name: 'Joyce Member', zoomId: 'zoom_p_member', time: '03:02 PM', relative: '00:02:15', text: "That is a solid start, but we need to focus on the remaining 22%. Many of them need additional coding practice and confidence in technical interviews." },
      { speakerId: facultyId, name: 'Prof. Rahul (Faculty)', zoomId: 'zoom_p_faculty', time: '03:05 PM', relative: '00:05:30', text: 'We should organize a 2-week intensive bootcamp focusing on coding, data structures, and system design next month.' },
      { speakerId: hodId, name: 'Dr. Joyce (HOD)', zoomId: 'zoom_p_hod', time: '03:08 PM', relative: '00:08:40', text: "Excellent. Let's make it mandatory for unplaced students. Can we also invite alumni from tech companies for guest lectures?" },
      { speakerId: memberId, name: 'Joyce Member', zoomId: 'zoom_p_member', time: '03:10 PM', relative: '00:10:00', text: 'Yes, I can contact alumni at Google and Amazon. They can run mock interview sessions.' }
    ];
    for (const t of m3Transcripts) {
      await db.query(
        `INSERT INTO transcripts (meeting_id, speaker_id, speaker_name, speaker_zoom_id, text, timestamp, relative_time)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [m3Id, t.speakerId, t.name, t.zoomId, t.text, t.time, t.relative]
      );
    }

    // MoM details
    const m3Summary = 'Placement rates were evaluated. The board approved a mandatory 2-week coding bootcamp for students yet to be placed, alongside mock interviews coordinated by alumni at major tech firms.';
    const m3Agendas = [
      { agenda: 'Placement Stats Review', discussion: 'Reviewed the 78% placement rate and targeted the remaining 22% for coding intervention.' },
      { agenda: 'Intensive Bootcamp', discussion: 'Prof. Rahul proposed a 2-week bootcamp starting next month. Approved by all members.' }
    ];
    const m3Decisions = [
      'Implement a mandatory 2-week coding and system design bootcamp for unplaced seniors.',
      'Organize alumni-led mock interviews in coordination with the placement cell.'
    ];
    const m3ActionItems = [
      { id: 'item_3_1', task: 'Create the curriculum and schedule for the 2-week coding bootcamp.', responsible_person: 'Prof. Rahul (Faculty)', deadline: 'By June 10th', status: 'In Progress' },
      { id: 'item_3_2', task: 'Reach out to alumni at Google and Amazon for mock interviews.', responsible_person: 'Joyce Member', deadline: 'By June 12th', status: 'Pending' }
    ];

    await db.query(
      `INSERT INTO minutes_of_meeting (meeting_id, summary, agenda_discussion, decisions, action_items, status, faculty_signature, hod_signature, principal_signature, recommendations, benediction, template_id, sections)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        m3Id,
        m3Summary,
        JSON.stringify(m3Agendas),
        JSON.stringify(m3Decisions),
        JSON.stringify(m3ActionItems),
        'Approved',
        'Prof. Rahul (Faculty) - Signed via App',
        'Dr. Joyce (HOD) - Approved',
        null,
        'Provide dedicated laboratory hours in the evening for bootcamp participants.',
        'Meeting ended with HOD welcoming the progress and thanking members.',
        1,
        defaultSections
      ]
    );

    // Action Items Table
    await db.query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [m3Id, 'Create the curriculum and schedule for the 2-week coding bootcamp.', facultyId, 'By June 10th', 'High', 'In Progress']
    );
    await db.query(
      'INSERT INTO action_items (meeting_id, task, assigned_to, deadline, priority, status) VALUES (?, ?, ?, ?, ?, ?)',
      [m3Id, 'Reach out to alumni at Google and Amazon for mock interviews.', memberId, 'By June 12th', 'Medium', 'Pending']
    );


    // ==========================================
    // MEETING 4: Next-Gen IoT and Edge Computing Curriculum (Scheduled In 2 Days)
    // ==========================================
    console.log('Seeding Meeting 4: Next-Gen IoT and Edge Computing Curriculum...');
    const date4 = new Date();
    date4.setDate(date4.getDate() + 2);
    const dateString4 = date4.toISOString().split('T')[0];

    const m4Result = await db.query(
      `INSERT INTO meetings (title, department_id, date, time, venue, organizer_id, agenda, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        'Next-Gen IoT and Edge Computing Curriculum',
        csDeptId,
        dateString4,
        '11:00 AM',
        'Zoom Room C',
        hodId,
        'Review hardware kits for IoT labs; Discuss collaboration with Raspberry Pi foundation.',
        'Scheduled'
      ]
    );
    const m4Id = m4Result.insertId;

    // Agenda Items
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m4Id, 'Hardware Kits Review', 'Reviewing procurement cost for Raspberry Pi and sensor kits.'
    ]);
    await db.query('INSERT INTO agenda_items (meeting_id, topic, description) VALUES (?, ?, ?)', [
      m4Id, 'Raspberry Pi Academy Partnership', 'Assessing training certification programs.'
    ]);

    // Participants
    const m4Participants = [
      { userId: hodId, zoomId: 'zoom_p_hod', name: 'Dr. Joyce (HOD)', email: 'organizer@college.edu', duration: 0, isHost: 1, status: 'Present', speaking: 0 },
      { userId: facultyId, zoomId: 'zoom_p_faculty', name: 'Prof. Rahul (Faculty)', email: 'participant@college.edu', duration: 0, isHost: 0, status: 'Present', speaking: 0 }
    ];
    for (const p of m4Participants) {
      await db.query(
        `INSERT INTO participants (meeting_id, user_id, zoom_id, name, email, duration, is_host, attendance_status, speaking_duration)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m4Id, p.userId, p.zoomId, p.name, p.email, p.duration, p.isHost, p.status, p.speaking]
      );
    }

    console.log('✅ Demo data force-seeded successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Error force seeding demo data:', err.stack);
    process.exit(1);
  }
};

forceSeedData();
