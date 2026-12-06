import { LegalPage } from "@/components/legal/LegalPage";

export const metadata = { title: "Privacy Policy" };

export default function Privacy() {
  return (
    <LegalPage title="Privacy Policy" updated="December 2026">
      <p>Your family&apos;s information is sensitive. This page explains, in plain language, what LittleSteps collects, why, and the choices you have under the Philippine Data Privacy Act of 2012 (RA 10173).</p>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account details:</strong> your name, email, optional contact number, language and account type.</li>
        <li><strong>Child information (parents):</strong> what you choose to enter, such as your child&apos;s name, birthday, observations, milestones, routines, notes and files.</li>
        <li><strong>Professional details:</strong> profession, licence number, qualifications, clinics, services, schedule, fees, and the credential documents you upload.</li>
        <li><strong>Messages and community posts</strong> you send in the app.</li>
        <li><strong>Subscription records</strong> such as your plan and payment status. Card details are entered with our payment provider and never reach LittleSteps.</li>
      </ul>

      <h2>How we use it</h2>
      <ul>
        <li>To run the app for you: show your records, send reminders and notifications, and connect you with professionals you choose.</li>
        <li>To verify professionals before they are shown to parents.</li>
        <li>To keep the community safe, including screening and moderating posts and messages.</li>
        <li>When you use the AI Assistant, the question you ask and the context needed to answer it are sent to our AI provider to generate a reply. We do not sell your data or use it for advertising.</li>
      </ul>

      <h2>Who can see what</h2>
      <ul>
        <li>Your child&apos;s records are visible to you and to caregivers you invite.</li>
        <li>A professional sees a child&apos;s records only if you share them, only for the period you choose, and each view is logged.</li>
        <li>Professional credential documents are stored privately. Only the professional and the LittleSteps verification team can open them, through short-lived secure links.</li>
        <li>An approved professional&apos;s public profile (name, profession, clinics, services, schedule and fees) is visible to parents.</li>
        <li>Access rules are enforced in our database, not only in the app screens.</li>
      </ul>

      <h2>Where it is stored</h2>
      <p>Data is stored with our hosting and database providers, encrypted in transit. We keep it while your account is active. When you delete your account, your account and the data linked to it, including your children&apos;s records and files, are deleted. Our payment provider keeps its own transaction records as the law requires.</p>

      <h2>Your rights</h2>
      <ul>
        <li>Get a copy of your data: Account settings → Download my data.</li>
        <li>Correct your information at any time in the app.</li>
        <li>Delete your account: Account settings → Delete account.</li>
        <li>Ask a privacy question or raise a concern through Support in the app. You may also contact the National Privacy Commission.</li>
      </ul>

      <h2>Children</h2>
      <p>Accounts are for adults. Children do not use LittleSteps directly; a parent or guardian manages their information.</p>
    </LegalPage>
  );
}
