import type { PlayerFinalReveal, PlayerRevealAggregates, PlayerRevealKeyEvidence } from '../../domain/player/player.reveal'
import { PlayerAvatar } from './PlayerVisualPrimitives'

export default function PlayerRevealPanel({ reveal, aggregates, keyEvidence = [], liarAvatarPath = null }: { reveal: PlayerFinalReveal; aggregates?: PlayerRevealAggregates | null; keyEvidence?: readonly PlayerRevealKeyEvidence[]; liarAvatarPath?: string | null }) {
  if (reveal.source_kind === 'BBL_SCENARIO') {
    const mark = (value: boolean | null | undefined) => value === true ? '✓' : '✕'
    return <section className="player-primary-moment player-reveal-panel" aria-labelledby="reveal-title">
      
      <div className="player-reveal-person"><PlayerAvatar name={reveal.liar_display_name} avatarPath={liarAvatarPath} size="lg" /><div><h2 id="reveal-title">Il Bugiardo era {reveal.liar_display_name}</h2></div></div>
      {reveal.reveal_narrative && <p className="player-copy">{reveal.reveal_narrative}</p>}
      <div className="player-reveal-facts mt-8 grid gap-5 sm:grid-cols-2">
        <section className="player-reveal-truth" aria-labelledby="reveal-who-title"><p className="player-overline">Chi</p><h3 id="reveal-who-title">{reveal.liar_display_name}</h3></section>
        <section className="player-reveal-truth" aria-labelledby="reveal-what-title"><p className="player-overline">Cosa</p><h3 id="reveal-what-title">{reveal.correct_what_label}</h3></section>
        <section className="player-reveal-truth" aria-labelledby="reveal-why-title"><p className="player-overline">Perché</p><h3 id="reveal-why-title">{reveal.correct_why_label}</h3></section>
      </div>
      <section className="player-reveal-roles mt-8 border-t border-border pt-5" aria-labelledby="reveal-roles-title">
        <p className="player-overline">I ruoli</p>
        <h3 id="reveal-roles-title" className="sr-only">I ruoli della partita</h3>
        <ul className="mt-3 grid gap-2 text-text">
          <li>Bugiardo: {reveal.liar_display_name}</li>
          <li>Complice: {reveal.accomplice_display_name}</li>
          <li>Capro Espiatorio: {reveal.scapegoat_display_name}</li>
        </ul>
        {reveal.scapegoat_explanation && <p className="player-copy">{reveal.scapegoat_explanation}</p>}
      </section>{aggregates && <RevealAggregatePanel aggregates={aggregates} />}{keyEvidence.length > 0 && <KeyEvidencePanel evidence={keyEvidence} />}
      {reveal.vote_target_display_name && <section className="reveal-block" aria-labelledby="reveal-own-vote-title"><p className="player-overline">Il tuo voto</p><h3 id="reveal-own-vote-title">{reveal.vote_target_display_name}</h3>{reveal.vote_is_correct === true && <p className="mt-3 text-success">Hai indovinato.</p>}{reveal.vote_is_correct === false && <p className="mt-3 text-danger">Non era il Bugiardo.</p>}</section>}
      {reveal.theory_submitted && <section className="reveal-block" aria-labelledby="reveal-theory-title">
        <p className="player-overline">La tua teoria</p>
        <h3 id="reveal-theory-title">Il tuo risultato</h3>
        <div className="mt-4 grid gap-2 text-text">
          <p>CHI {mark(reveal.theory_who_correct)}, {reveal.theory_who_display_name}</p>
          <p>COSA {mark(reveal.theory_what_correct)}, {reveal.theory_what_label}</p>
          <p>PERCHÉ {mark(reveal.theory_why_correct)}, {reveal.theory_why_label}</p>
          <p className="mt-2 font-semibold text-primary">Hai ricostruito {reveal.theory_dimensions_correct ?? 0} su 3 elementi.</p>
        </div>
      </section>}
    </section>
  }

  return <section className="player-primary-moment player-reveal-panel" aria-labelledby="reveal-title">
    
    <div className="player-reveal-person"><PlayerAvatar name={reveal.liar_display_name} avatarPath={liarAvatarPath} size="lg" /><div><h2 id="reveal-title">Il Bugiardo era {reveal.liar_display_name}</h2></div></div>
    <div className="mt-8 grid gap-6">
      <section aria-labelledby="reveal-vote-title" className="reveal-block">
        <p className="player-overline">Il tuo voto</p>
        <h3 id="reveal-vote-title">{reveal.vote_target_display_name ?? 'Nessun voto registrato'}</h3>
        {reveal.vote_is_correct === true && <p className="mt-3 text-success">Hai indovinato.</p>}
        {reveal.vote_is_correct === false && <p className="mt-3 text-danger">Non era il Bugiardo.</p>}
      </section>
      <section aria-labelledby="reveal-truth-title" className="reveal-block">
        <p className="player-overline">La verità</p>
        <h3 id="reveal-truth-title">La {reveal.controlled_lie_dimension} reale era {reveal.truthful_value}.</h3>
      </section>
      <section aria-labelledby="reveal-lie-title" className="reveal-block">
        <p className="player-overline">La bugia</p>
        <h3 id="reveal-lie-title">Durante il gioco è stata trasformata in {reveal.altered_value}.</h3>
      </section>
      <div className="grid gap-5 border-t border-border pt-5 sm:grid-cols-2">
        <section aria-labelledby="reveal-accomplice-title"><p className="player-overline">Il complice</p><h3 id="reveal-accomplice-title">{reveal.accomplice_display_name}</h3></section>
        <section aria-labelledby="reveal-scapegoat-title"><p className="player-overline">Il capro espiatorio</p><h3 id="reveal-scapegoat-title">{reveal.scapegoat_display_name}</h3></section>
      </div>
    </div>{aggregates && <RevealAggregatePanel aggregates={aggregates} />}{keyEvidence.length > 0 && <KeyEvidencePanel evidence={keyEvidence} />}
  </section>
}

function KeyEvidencePanel({ evidence }: { evidence: readonly PlayerRevealKeyEvidence[] }) {
  return <section className="reveal-block" aria-labelledby="reveal-key-evidence-title"><p className="player-overline">Gli indizi decisivi che hai ricevuto</p><h3 id="reveal-key-evidence-title">Indizi chiave</h3><ul className="mt-4 grid gap-3 text-text">{evidence.map((item) => <li key={item.evidenceId}>{item.text}</li>)}</ul></section>
}

function RevealAggregatePanel({ aggregates }: { aggregates: PlayerRevealAggregates }) {
  const most = Math.max(1, ...aggregates.voteDistribution.map((vote) => vote.votes))
  const { LOW = 0, MEDIUM = 0, HIGH = 0 } = aggregates.confidenceDistribution
  return <section className="reveal-block" aria-labelledby="reveal-aggregate-title">
    
    <h3 id="reveal-aggregate-title">Chi avete accusato</h3>
    <ul className="reveal-votes">{aggregates.voteDistribution.map((vote) => <li key={vote.playerId}><span>{vote.displayName}: {vote.votes} {vote.votes === 1 ? 'voto' : 'voti'}</span><i aria-hidden="true" style={{ width: `${(vote.votes / most) * 100}%` }} /></li>)}</ul>
    <ul className="reveal-confidence" aria-label="Quanto era sicura la sala"><li>Poco sicuro: {LOW}</li><li>Abbastanza sicuro: {MEDIUM}</li><li>Molto sicuro: {HIGH}</li></ul>
    {aggregates.theoryChanges.length > 0 && <ul className="reveal-changes" aria-label="Cambi di teoria">{aggregates.theoryChanges.map((change, index) => <li key={`${String(change.tableNumber ?? index)}-${String(change.checkpoint ?? index)}`}>Il tavolo {String(change.tableNumber ?? '')} è passato da {String(change.initialPlayerName ?? 'un sospetto')} a {String(change.finalPlayerName ?? 'un altro sospetto')}.</li>)}</ul>}
  </section>
}
