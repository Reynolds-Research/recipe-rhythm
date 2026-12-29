import { useLook } from '../../hooks/useLook'

/**
 * The privacy policy (PRD-010 2.4). Plain words, and only what the app really
 * does: change this when the app starts sending or keeping something new, and
 * move the date.
 *
 * The contact address is a build setting (VITE_CONTACT_EMAIL), because the
 * code is public.
 */
const UPDATED = 'December 28, 2026'

function Part({ title, children }) {
  return (
    <section className="space-y-2">
      <h3 className="section-heading">{title}</h3>
      {children}
    </section>
  )
}

const P = ({ children }) => <p className="body-text">{children}</p>
const List = ({ children }) => <ul className="body-text list-disc pl-5 space-y-2">{children}</ul>
const Out = ({ href, children }) => (
  <a href={href} target="_blank" rel="noreferrer" className="text-brand-600 underline">{children}</a>
)

export default function PolicyText() {
  const { name } = useLook()
  const contact = import.meta.env.VITE_CONTACT_EMAIL
  return (
    <div className="space-y-6">
      <P>
        {name} is a small meal-planning app made by one person, Matt Reynolds. There are no ads, no
        trackers, and nothing is sold. Last updated {UPDATED}.
      </P>

      <Part title="What the app keeps">
        <List>
          <li><strong>Your account:</strong> your email address, a scrambled form of your password, and your first name if you add it.</li>
          <li><strong>Your kitchen:</strong> the recipes, photos, links and notes you add, your meal plans, grocery lists and food preferences, including any dietary restrictions you pick.</li>
          <li><strong>How much AI you use:</strong> a count and its cost, to keep the app affordable.</li>
          <li><strong>Technical records:</strong> the companies that run the app log things like your internet address and errors, for security.</li>
        </List>
        <P>
          It comes from what you type, paste, photograph or share into the app. It’s used to run the
          app for you, and for nothing else. People in your household see the same kitchen.
        </P>
      </Part>

      <Part title="AI">
        <P>
          If you allow it, the app sends what it needs to Claude, an AI service from Anthropic, to read
          recipes, tidy recipe names and build grocery lists. That is the recipe’s name, link, text and
          pictures, the meals and ingredients in the week you’re shopping for, your pantry staples and how
          many people you cook for. Your email address and your name aren’t sent, unless they’re in what you add.
        </P>
        <P>
          Anthropic’s terms say it may not train its AI on this, and that it’s normally deleted within 30
          days. It can be kept longer if it’s flagged as misuse or the law requires it.{' '}
          <Out href="https://privacy.claude.com">Anthropic’s privacy center</Out> has the details.
        </P>
        <P>You can turn AI off at any time in Settings. You can still save recipes and plan meals by hand.</P>
      </Part>

      <Part title="Who else handles it">
        <List>
          <li><strong>Supabase</strong> stores your account and your kitchen.</li>
          <li><strong>Vercel</strong> runs the website and its server.</li>
          <li><strong>Resend</strong>, an email service, delivers the code when you forget your password, so it sees your email address.</li>
          <li><strong>Google</strong> supplies the app’s lettering (Google Fonts), so it sees your internet address and browser type when the app opens.</li>
          <li><strong>Recipe websites:</strong> when you add a link, our server opens that page. The site doesn’t learn who asked.</li>
          <li><strong>Amazon</strong> gets your grocery list only when you tap Send to Whole Foods.</li>
          <li><strong>Your phone or browser’s maker</strong> may turn your speech into text when you use the microphone.</li>
        </List>
        <P>
          These companies handle it to provide their service, and have to protect it. Google, Amazon and
          recipe websites follow their own privacy policies.
        </P>
      </Part>

      <Part title="Photos">
        <P>
          A photo you attach to a recipe has a long web address that isn’t listed anywhere, but anyone
          who has the exact address can open it. Please don’t attach anything private.
        </P>
      </Part>

      <Part title="How long, and how to delete it">
        <P>
          Your kitchen is kept while you have an account. A recipe you remove is hidden, and is erased when
          your kitchen is.
        </P>
        <P>
          To delete everything, open Settings and choose <strong>Delete my account</strong>. It happens
          right away. If you share your kitchen, it stays with the other person, without your name on it;
          when the last person leaves, all of it is deleted. Backups can hold a copy for a short time after that.
        </P>
        <P>
          Two things stay, with no link to you: the AI’s answers about recipe and ingredient names, which
          are reused for everyone, and the total cost of AI.
        </P>
      </Part>

      <Part title="Children">
        <P>The app is for adults who cook. It isn’t meant for children under 13.</P>
      </Part>

      <Part title="Questions and changes">
        <P>
          {contact
            ? <>Write to <a href={`mailto:${contact}`} className="text-brand-600 underline">{contact}</a>, also to ask for a copy of your data or to have it deleted for you.</>
            : 'Ask the person who invited you to the app, also for a copy of your data or to have it deleted for you.'}
          {' '}If this policy changes, the date at the top changes too.
        </P>
      </Part>
    </div>
  )
}
