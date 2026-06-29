const db = require('./config/db');

const seedDemoData = async () => {
  try {
    console.log('Starting demo data seeding...');
    await db.initDb();

    // 1. Check if we already have meetings seeded
    const existingMeetings = await db.query('SELECT id FROM meetings LIMIT 1');
    if (existingMeetings.rows.length > 0) {
      console.log('Meetings already exist in database. Skipping demo seeding.');
      process.exit(0);
    }

    // Get HOD user id
    const hodUser = await db.query('SELECT id FROM users WHERE email = $1', ['hod@college.edu']);
    const hodId = hodUser.rows[0]?.id || 2;

    // 2. Create Meeting 1: Completed Curriculum Review
    const date1 = new Date();
    date1.setDate(date1.getDate() - 1); // Yesterday
    const dateString1 = date1.toISOString().split('T')[0];

    console.log('Seeding Completed Curriculum Review meeting...');
    const meeting1Result = await db.query(
      `INSERT INTO meetings (title, agenda, date, start_time, duration, venue, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id`,
      [
        'Board of Studies Curriculum Review',
        'Review sixth-semester computer science electives; Discuss introduction of Cloud Computing & Kubernetes; Review credit allocation for laboratory courses.',
        dateString1,
        '10:30 AM',
        45,
        'Zoom Room B',
        'Completed',
        hodId
      ]
    );
    const meeting1Id = meeting1Result.rows[0].id;

    // 3. Create Meeting 2: Scheduled Annual Fest Budget
    const date2 = new Date();
    date2.setDate(date2.getDate() + 2); // In 2 days
    const dateString2 = date2.toISOString().split('T')[0];

    console.log('Seeding Scheduled Fest Budget meeting...');
    await db.query(
      `INSERT INTO meetings (title, agenda, date, start_time, duration, venue, status, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        'Annual Fest Budget Planning',
        'Finalize total budget allocation for cultural and tech events; Draft sponsorship decks; Review quotes from stage vendors.',
        dateString2,
        '02:00 PM',
        60,
        'Conference Hall',
        'Scheduled',
        hodId
      ]
    );

    // 4. Seed Participants for Completed Meeting 1
    console.log('Seeding participants for meeting 1...');
    const participants = [
      { zoom_id: 'zoom_p_hod', name: 'Dr. Joyce (HOD)', email: 'hod@college.edu', role: 'HOD', status: 'Present', duration: 45 },
      { zoom_id: 'zoom_p_faculty', name: 'Prof. Rahul (Faculty)', email: 'faculty@college.edu', role: 'Faculty', status: 'Present', duration: 43 },
      { zoom_id: 'zoom_p_member', name: 'Joyce Member', email: 'member@college.edu', role: 'Committee Member', status: 'Present', duration: 40 },
      { zoom_id: 'zoom_p_external', name: 'Dr. Sarah (External Expert)', email: 'sarah.ext@univ.edu', role: 'Committee Member', status: 'Present', duration: 35 },
      { zoom_id: 'zoom_p_absent', name: 'Prof. Amit (Faculty)', email: 'amit@college.edu', role: 'Faculty', status: 'Absent', duration: 0 }
    ];

    for (const p of participants) {
      let joinTime = null;
      let leaveTime = null;
      if (p.status === 'Present') {
        const jTime = new Date(date1);
        jTime.setHours(10, 30 + (45 - p.duration), 0);
        const lTime = new Date(date1);
        lTime.setHours(11, 15, 0);
        joinTime = jTime.toISOString();
        leaveTime = lTime.toISOString();
      }

      await db.query(
        `INSERT INTO participants (meeting_id, zoom_id, name, email, join_time, leave_time, duration, attendance_status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [meeting1Id, p.zoom_id, p.name, p.email, joinTime, leaveTime, p.duration, p.status]
      );
    }

    // 5. Seed Transcripts for Completed Meeting 1
    console.log('Seeding transcripts for meeting 1...');
    const transcriptLines = [
      { speaker_name: 'Dr. Joyce (HOD)', speaker_zoom_id: 'zoom_p_hod', text: 'Welcome board members. Let us begin our curriculum review session for the Computer Science department. Today we want to focus on sixth-semester electives.', relative_time: '00:00:10' },
      { speaker_name: 'Prof. Rahul (Faculty)', speaker_zoom_id: 'zoom_p_faculty', text: 'Thank you, Dr. Joyce. I propose introducing a new course on Cloud Computing and Kubernetes. Containerization is highly requested by our industry recruiters.', relative_time: '00:01:05' },
      { speaker_name: 'Dr. Sarah (External Expert)', speaker_zoom_id: 'zoom_p_external', text: 'I support this proposal. However, we must ensure it is not purely theoretical. Students need hands-on laboratory exercises with cloud platforms.', relative_time: '00:02:15' },
      { speaker_name: 'Joyce Member', speaker_zoom_id: 'zoom_p_member', text: 'Agreed. If we make it a lab-oriented elective, what should the credits breakdown look like? Can we do 3 credits for theory and 1 credit for lab sessions?', relative_time: '00:03:40' },
      { speaker_name: 'Prof. Rahul (Faculty)', speaker_zoom_id: 'zoom_p_faculty', text: 'A 3-1 credits breakdown fits the department structure perfectly. I can draft the course topics and outline the lab experiments.', relative_time: '00:05:00' },
      { speaker_name: 'Dr. Joyce (HOD)', text: 'Excellent. Let us finalize this. Rahul, please design the complete course syllabus and lab manual contents. We need to submit it by next Monday.', relative_time: '00:06:30' },
      { speaker_name: 'Prof. Rahul (Faculty)', speaker_zoom_id: 'zoom_p_faculty', text: 'Sure, I will draft the syllabus outline and email the document to the committee by next Monday, May 25th.', relative_time: '00:07:45' },
      { speaker_name: 'Joyce Member', speaker_zoom_id: 'zoom_p_member', text: 'I will prepare the comparative credits analysis of other colleges for the board report.', relative_time: '00:08:50' },
      { speaker_name: 'Dr. Joyce (HOD)', speaker_zoom_id: 'zoom_p_hod', text: 'Thank you, Joyce. Let us confirm the decision. The cloud elective is approved for sixth-semester students. We will convene next week for final sign-off.', relative_time: '00:10:15' }
    ];

    for (const t of transcriptLines) {
      await db.query(
        `INSERT INTO transcripts (meeting_id, speaker_name, speaker_zoom_id, text, relative_time)
         VALUES ($1, $2, $3, $4, $5)`,
        [meeting1Id, t.speaker_name, t.speaker_zoom_id || 'zoom_sim_user', t.text, t.relative_time]
      );
    }

    // 6. Seed Minutes of Meeting (MoM) draft
    console.log('Seeding MoM draft...');
    const momSummary = 'The curriculum review committee met to evaluate updates for the Computer Science syllabus. The principal decision taken was to introduce a new elective on Cloud Computing & Kubernetes for sixth-semester students. The course will feature a combined lecture and practical laboratory format to boost practical skillsets.';
    
    const momAgendas = [
      { agenda: 'Cloud Elective Course Proposal', discussion: 'Prof. Rahul presented the rationale for Cloud Computing and Kubernetes. Dr. Sarah supported this with the recommendation of including a solid lab component.' },
      { agenda: 'Credit Allocation Structure', discussion: 'The committee deliberated on credit division and finalized a 3-credit theory plus 1-credit practical structure.' }
    ];

    const momDecisions = [
      'Approved the introduction of Cloud Computing & Kubernetes as a seventh/sixth semester elective.',
      'Approved the 3-1 credit allocation model for the new elective course.'
    ];

    const momActionItems = [
      { id: 'item_seed_1', task: 'Design course syllabus outline and draft lab manual exercises.', responsible_person: 'Prof. Rahul (Faculty)', deadline: 'By next Monday', status: 'Pending' },
      { id: 'item_seed_2', task: 'Prepare credit comparison index sheet across autonomous institutes.', responsible_person: 'Joyce Member', deadline: 'Next Wednesday', status: 'In Progress' }
    ];

    await db.query(
      `INSERT INTO minutes_of_meeting (meeting_id, summary, agenda_discussion, decisions, action_items, status, faculty_signature, hod_signature, principal_signature, recommendations, benediction, template_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
      [
        meeting1Id,
        momSummary,
        momAgendas,
        momDecisions,
        momActionItems,
        'Pending HOD Approval',
        'Prof. Rahul (Signed via App on ' + yesterdayString() + ')',
        null,
        null,
        'It is recommended to allocate a cloud sandbox environment budget of $200 per student for containerization labs.',
        'The curriculum committee meeting concluded with a short thanksgiving prayer led by Prof. Rahul.',
        1 // Academic Board Template
      ]
    );

    console.log('Demo data seeded successfully!');
    process.exit(0);
  } catch (err) {
    console.error('Error seeding demo data:', err.message);
    process.exit(1);
  }
};

const yesterdayString = () => {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date.toLocaleDateString();
};

seedDemoData();
