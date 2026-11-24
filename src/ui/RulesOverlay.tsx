// In-game rules, generated from the match's own ruleset. Opening it never touches the game state.

import { describeRules } from '../rules/describe';
import type { RulesConfig } from '../rules/schema';

export function RulesOverlay({ rules, onClose, focus }: { rules: RulesConfig; onClose: () => void; focus?: 'jokers' }) {
  const sections = describeRules(rules).filter((s) => !focus || s.id === focus);
  return (
    <div className="modal" role="dialog" aria-modal="true" aria-labelledby="rules-title" onClick={onClose}>
      <div className="modal__card rules" onClick={(e) => e.stopPropagation()}>
        <h1 id="rules-title">{focus === 'jokers' ? 'Joker rules' : rules.name}</h1>
        {!focus && <p className="rules__desc">{rules.description}</p>}
        {sections.map((s) => (
          <section key={s.id}>
            <h2>{s.title}</h2>
            <ul>{s.items.map((t, i) => <li key={i}>{t}</li>)}</ul>
          </section>
        ))}
        <div className="modal__actions">
          <button ref={(el) => el?.focus({ preventScroll: true })} className="btn btn--primary" onClick={onClose}>Back to the table</button>
        </div>
      </div>
    </div>
  );
}
