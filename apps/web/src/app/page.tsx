export default function Home() {
  return (
    <main className="page">
      <section className="card" aria-labelledby="page-title">
        <p className="eyebrow">STRANGER CHAT</p>
        <h1 id="page-title">A new conversation starts with hello.</h1>
        <p className="description">
          Meet someone new for a simple, anonymous text chat.
        </p>
        <p className="status" role="status">
          Chat is not available yet. The app is running, and the conversation
          experience is still being built.
        </p>
        <p className="principles">Anonymous · text only · no accounts</p>
      </section>
    </main>
  );
}
