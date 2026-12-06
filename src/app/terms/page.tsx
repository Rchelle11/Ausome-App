import { LegalPage } from "@/components/legal/LegalPage";

export const metadata = { title: "Terms of Use" };

export default function Terms() {
  return (
    <LegalPage title="Terms of Use" updated="December 2026">
      <p>These terms explain how LittleSteps works and what we ask of everyone who uses it. By creating an account you agree to them.</p>

      <h2>What LittleSteps is, and is not</h2>
      <ul>
        <li>LittleSteps helps parents record observations about their child, learn about development and find support.</li>
        <li>It does <strong>not</strong> diagnose any condition, prescribe therapy or medicine, or replace your pediatrician or other professionals.</li>
        <li>Answers from the AI Assistant are general information. They can be wrong. Always check with a qualified professional before making decisions about your child&apos;s health or care.</li>
        <li>In an emergency, contact your local emergency services or go to the nearest hospital.</li>
      </ul>

      <h2>Accounts</h2>
      <ul>
        <li>There are two kinds of sign-up account: <strong>Parent</strong> and <strong>Professional</strong>. Each account has one type. Use a separate email if you need both.</li>
        <li>You cannot change your own account type. Administrator accounts are created only by the LittleSteps team.</li>
        <li>Give accurate information and keep your password private. You are responsible for activity on your account.</li>
      </ul>

      <h2>Parents</h2>
      <ul>
        <li>Add only children you are a parent or legal guardian of, or that their parent has invited you to help care for.</li>
        <li>The Free plan stays free. Plus is a paid subscription; prices and what it includes are shown on the Pricing page before you pay. Payments are handled by our payment provider; LittleSteps does not see or store your card number.</li>
        <li>Records you share with a professional are visible to them only for the time you choose, and you can stop sharing at any time.</li>
      </ul>

      <h2 id="professionals">Professionals</h2>
      <ul>
        <li>Joining, listing and verification are free for professionals. LittleSteps never charges professionals.</li>
        <li>You confirm that the details and documents you submit (including your PRC licence) are true, current and your own.</li>
        <li>Your profile is shown to parents only after our team has reviewed and approved your credentials. Until then your status is shown as Pending, Under review or Additional information required, and you cannot receive appointment requests.</li>
        <li>We may suspend or remove a listing if credentials expire, cannot be verified, or are found to be false, or if these terms are broken.</li>
        <li>Do not diagnose or prescribe through messages without a proper consultation. Follow the professional and ethical rules of your field.</li>
        <li>Treat any child record a parent shares with you as confidential, and use it only to support that child.</li>
      </ul>

      <h2>Parent Circle and messages</h2>
      <ul>
        <li>Be kind. No harassment, hate, sharing of other people&apos;s private information, spam or selling.</li>
        <li>Do not post identifiable photos or details of other people&apos;s children.</li>
        <li>Posts and chat messages are screened, and moderators may remove content or limit accounts that break these rules.</li>
      </ul>

      <h2>Changes and ending your account</h2>
      <ul>
        <li>You can delete your account at any time from Account settings.</li>
        <li>We may update these terms. If a change is significant, we will tell you in the app before it takes effect.</li>
      </ul>
    </LegalPage>
  );
}
