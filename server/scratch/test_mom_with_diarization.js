const db = require('../config/db');
const { generateMomInternal } = require('../controllers/momController');
const { OpenAI } = require('openai');
require('dotenv').config();

const dialogue = [
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Good morning everyone. Thanks for joining. The main objective of today's meeting is to review the progress of learning management system projects. Discuss the pending modules, identify any blockers and finalize the tasks for upcoming sprint. Before we begin, does anyone have anything urgent to add to the agenda?"
  },
  {
    "speaker_name": "David",
    "text": "Nothing urgent from my side."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "I think we should spend some time reviewing the feedback received from the client after last week's demo because there were quite a few changes ahead."
  },
  {
    "speaker_name": "Sarah",
    "text": "Agreed. Some of these requests impact both the front end and back end so it would be good to discuss the discussions before we come into timelines."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Perfect. Let's start with the current project status. Saurabh, can you walk us through the front end progress?"
  },
  {
    "speaker_name": "Speaker 1",
    "text": "Sure. The dashboard module is completed and has been applied to the staging and driving. The user management screens are about 90% complete. Planning work involves role-based access restrictions and a few UI refinements requested by the client. We also completed the responsive design fixes for tablet devices but mobile testing is still in progress."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "That's good progress. Were there any issues encountered during development?"
  },
  {
    "speaker_name": "Speaker 1",
    "text": "The main issue was integrating the analytics which is because the API responses changed midway through development. We had to update several components which delayed testing by a couple of days."
  },
  {
    "speaker_name": "Speaker 1",
    "text": "That change was on the backend side. We updated the analytics endpoint to improve the focus. Unfortunately, the documentation was updated immediately which caused some confusion. Let's ensure API changes are communicated more proactively moving forward."
  },
  {
    "speaker_name": "Speaker 1",
    "text": "On the backend side, the authentication service, user management APIs and reporting services are complete. We are currently working on the notification service. The email notifications are functioning, but push notifications still require additional testing."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Is the notification service dependent on any third‑party provider?"
  },
  {
    "speaker_name": "Speaker 1",
    "text": "Yes. By using your cloud messaging service for push notifications. Integration is mostly complete but we are experiencing intermittent delivery delays during peak load testing."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Do we know the cost implications?"
  },
  {
    "speaker_name": "Speaker 1",
    "text": "Not yet. We are collecting logs and data to identify whether the issue originates from our implementation or the provider's infrastructure."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "From the front‑end perspective we have already integrated the notification centre, so once the backend issue is resolved we should be able to complete testing quickly."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Great. David, can you provide an update on quality assurance activities?"
  },
  {
    "speaker_name": "David",
    "text": "Sure. We will complete the first round of functional testing for the dashboard and the user‑management module. In phase 2‑3 we have resolved 70 defects; the remaining six are mostly minor UI validation bugs. Any critical defects? The condition is not good. However, we did identify a potential performance issue: loading a large report with 10,000 records exceeds the response‑time threshold."
  },
  {
    "speaker_name": "Michael",
    "text": "We are aware of that. We have an optimisation task planned for the sprint that should address the issue through database indexing and query improvements."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Excellent. Let's move on to the client feedback. Sarah, could you summarize the key requests?"
  },
  {
    "speaker_name": "Sarah",
    "text": "The client highlighted three major items. First, they want advanced filter functionality for reports."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Okay."
  },
  {
    "speaker_name": "Sarah",
    "text": "Second, they need a comprehensive audit log. Do you know how much effort that could require?"
  },
  {
    "speaker_name": "Speaker 2",
    "text": "For the backend, implementing comprehensive audit tracking would probably take about a week. We would need to capture additional events and store them efficiently. The front‑end changes would take around three to four days depending on the final design requirements."
  },
  {
    "speaker_name": "Sarah",
    "text": "Given our current schedule, can you accommodate all three requests in the upcoming release?"
  },
  {
    "speaker_name": "David",
    "text": "Technically yes, but it would increase risk. I would recommend prioritising the reporting filters and the course‑scheduling feature first because those provide the most business value."
  },
  {
    "speaker_name": "Speaker 2",
    "text": "Hi, Adhri. The audit log would potentially be moved to a separate service. If you have no core functionality left, I am right. I don't want to be a developer."
  },
  {
    "speaker_name": "Sarah",
    "text": "That seems reasonable. I will discuss prioritisation with the client and confirm expectations."
  },
  {
    "speaker_name": "Sarah",
    "text": "Another point raised by the client was user onboarding. New users found some workflows confusing."
  },
  {
    "speaker_name": "David",
    "text": "Did they provide specific examples?"
  },
  {
    "speaker_name": "Sarah",
    "text": "Yes, the course‑creation workflow requires users to navigate across multiple screens. They suggest adding a guided wizard to simplify the process."
  },
  {
    "speaker_name": "Michael",
    "text": "From a technical standpoint that wouldn't be difficult, but the challenge is designing a user experience that remains flexible for advanced users."
  },
  {
    "speaker_name": "Sarah",
    "text": "Perhaps we can look at the flow and see where a wizard could be injected without breaking existing power‑user paths."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Okay. That's a good suggestion. Let's document it as a potential enhancement."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "I also want to discuss infrastructure. Our staging environment has been experiencing slower response times over the past week. Is it affecting testing?"
  },
  {
    "speaker_name": "Michael",
    "text": "I guess you'll see the impact. It's partially automated, but some long‑running jobs are still taking more time than expected."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "What about you, Michael?"
  },
  {
    "speaker_name": "Michael",
    "text": "Initial analysis suggests the issue is related to insufficient database resources. We've seen increased usage as more services scale."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "What's the proposed solution?"
  },
  {
    "speaker_name": "Michael",
    "text": "Upgrading the database instance should resolve the issue. The estimated cost increase is relatively small. Please prepare the details and send them to me for approval."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "While we are discussing infrastructure, should we also consider setting up additional monitoring dashboards? It would help us detect performance regressions earlier."
  },
  {
    "speaker_name": "Michael",
    "text": "That's already under consideration. We've evaluated several monitoring tools and can present recommendations next week."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Sounds good. Let's also review sprint planning. What are the highest‑priority tasks for the next two weeks?"
  },
  {
    "speaker_name": "Speaker 1",
    "text": "From the front‑end side: complete the user‑management screens, implement report builders, perform mobile‑responsive testing, and address the feedback items."
  },
  {
    "speaker_name": "Michael",
    "text": "Back‑end priorities include completing the notification service, optimising report performance, implementing report filtering APIs, and addressing the infrastructure issues we just discussed."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Do we anticipate any resource constraints?"
  },
  {
    "speaker_name": "Speaker 1",
    "text": "The front‑end team should be fine; they have capacity to deliver the items listed."
  },
  {
    "speaker_name": "Michael",
    "text": "Backend capacity is tighter because two developers are supporting another project, but we should still meet our commitments."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "If additional requests come in, we will evaluate them carefully before accepting them into this sprint."
  },
  {
    "speaker_name": "Speaker 1",
    "text": "We occasionally encounter development issues that delay testing, but we are working on automating more of the deployment pipeline to reduce manual errors."
  },
  {
    "speaker_name": "Michael",
    "text": "Automation will definitely help us move faster."
  },
  {
    "speaker_name": "David",
    "text": "Excellent. Automation will definitely help us move faster."
  },
  {
    "speaker_name": "Sarah",
    "text": "I also think we should schedule a usability review before the next client demo. It would allow us to identify any UX issues early."
  },
  {
    "speaker_name": "Sarah",
    "text": "We can involve a few internal users, gather feedback, and incorporate the findings into the next sprint."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Great idea. Let's organise the usability reviews and send the plan to me."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Before we wrap up, I'd like clarification on the release timeline. Are we still targeting the end of the month?"
  },
  {
    "speaker_name": "David",
    "text": "Yes, that's still the target. We'll reassess after reviewing progress at the end of this sprint."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "The timeline seems achievable if we keep scope under control."
  },
  {
    "speaker_name": "David",
    "text": "Agree, most of the remaining work appears manageable."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Perfect. To summarise: We'll prioritise the report filters and course‑scheduling feature, continue investigating notification delays, optimise reporting performance, schedule a usability review and review infrastructure upgrades. I'll communicate the prioritisation decisions to the client and provide updates once I receive feedback."
  },
  {
    "speaker_name": "Dr. Joyce (HOD)",
    "text": "Thanks everyone for joining and for your contribution. Let's reconvene next week to review progress and capture any new issues. Thank you. Bye."
  }
];

async function main() {
  await db.initDb();
  
  console.log('Ensuring meeting 95 exists in the database...');
  await db.query('DELETE FROM meetings WHERE id = 95');
  await db.query(`
    INSERT INTO meetings (id, title, date, time, venue, organizer_id, agenda, status, template_id) 
    VALUES (95, 'Faculty meeting 95', '2026-06-25', '10:00 AM', 'Zoom Room A', 1, 'Standard Agenda', 'Completed', 'mcc-faculty-default')
  `);

  console.log('Clearing existing transcripts for meeting 95...');
  await db.query('DELETE FROM transcripts WHERE meeting_id = 95');

  console.log('Inserting segmented transcripts...');
  let idx = 0;
  for (const turn of dialogue) {
    const secondsOffset = idx * 10;
    const h = Math.floor(secondsOffset / 3600).toString().padStart(2, '0');
    const m = Math.floor((secondsOffset % 3600) / 60).toString().padStart(2, '0');
    const s = (secondsOffset % 60).toString().padStart(2, '0');
    const relative_time = `${h}:${m}:${s}`;
    
    await db.query(
      'INSERT INTO transcripts (meeting_id, speaker_name, text, relative_time) VALUES (?, ?, ?, ?)',
      [95, turn.speaker_name, turn.text, relative_time]
    );
    idx++;
  }

  console.log('Regenerating MoM using generateMomInternal...');
  const openRouterKey = process.env.OPENROUTER_API_KEY;
  const activeOpenAI = new OpenAI({
    apiKey: openRouterKey,
    baseURL: 'https://openrouter.ai/api/v1'
  });

  const mom = await generateMomInternal(95, activeOpenAI, {});
  console.log('--- REGENERATED MoM ---');
  console.log('SUMMARY:', mom.summary);
  console.log('SECTIONS:');
  const sections = typeof mom.sections === 'string' ? JSON.parse(mom.sections) : mom.sections;
  sections.forEach(sect => {
    console.log(`[${sect.romeral || sect.label}]`);
    console.log(sect.content);
  });
}

main().catch(console.error).finally(() => process.exit(0));
