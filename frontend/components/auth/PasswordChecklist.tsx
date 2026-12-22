import { passwordChecklist } from '@/lib/passwordPolicy';

type Props = { password: string; email: string; fullName?: string };

export function PasswordChecklist({ password, email, fullName }: Props) {
  return (
    <ul id="password-rules" aria-live="polite" className="space-y-1 text-sm">
      {passwordChecklist(password, { email, fullName }).map((rule) =>
        rule.id === 'name' && fullName === undefined ? (
          <li key={rule.id} data-rule={rule.id}>
            Does not contain your name (checked on submit)
          </li>
        ) : (
          <li
            key={rule.id}
            data-rule={rule.id}
            data-ok={rule.ok}
            className={rule.ok ? 'text-green-700 dark:text-green-400' : 'text-muted-foreground'}
          >
            <span aria-hidden="true">{rule.ok ? '✓' : '○'}</span> {rule.label}
            <span className="sr-only">{rule.ok ? ' (met)' : ' (not met yet)'}</span>
          </li>
        ),
      )}
    </ul>
  );
}
