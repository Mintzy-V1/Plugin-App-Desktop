import type { ReactNode } from 'react';
import { AlertTriangle, Info, Lightbulb, OctagonAlert } from 'lucide-react';
import type { BrokerType } from '../components/plugin/ConnectBrokerForm';
import FivePaisaSetup from '../components/plugin/FivePaisaSetup';

export interface GuideSection {
  id: string;
  title: string;
  body: ReactNode;
}

const BROKER_NAME: Record<BrokerType, string> = {
  angle_one: 'Angel One',
  tradex: 'TradeX',
  bear_street: 'GLOBE CAPITALS',
  firstock: 'Firstock',
  fivepaisa: '5paisa',
  unsupported: 'your broker',
};

const CALLOUT = {
  tip: {
    wrap: 'border-gain/25 bg-gradient-to-br from-gain-soft to-surface',
    well: 'bg-gain-action text-on-primary',
    title: 'text-gain',
    Icon: Lightbulb,
  },
  note: {
    wrap: 'border-brand/25 bg-gradient-to-br from-info-soft to-surface',
    well: 'bg-primary text-on-primary',
    title: 'text-info',
    Icon: Info,
  },
  warn: {
    wrap: 'border-attention/25 bg-gradient-to-br from-attention-soft to-surface',
    well: 'bg-attention-action text-on-primary',
    title: 'text-attention',
    Icon: AlertTriangle,
  },
  danger: {
    wrap: 'border-loss/25 bg-gradient-to-br from-loss-soft to-surface',
    well: 'bg-loss-action text-on-primary',
    title: 'text-loss',
    Icon: OctagonAlert,
  },
} as const;

function Callout({
  tone,
  title,
  children,
}: {
  tone: keyof typeof CALLOUT;
  title: string;
  children: ReactNode;
}) {
  const { wrap, well, title: titleClass, Icon } = CALLOUT[tone];
  return (
    <aside className={`flex w-full gap-3.5 rounded-xl border ${wrap} px-4 py-4 sm:px-5 sm:py-[18px]`}>
      <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl shadow-sm ${well}`} aria-hidden="true">
        <Icon className="h-4 w-4" strokeWidth={2.25} />
      </span>
      <div className="min-w-0 flex-1 pt-0.5">
        <p className={`text-[11px] font-semibold uppercase tracking-[0.14em] ${titleClass}`}>
          {title}
        </p>
        <div className="mt-2 space-y-2.5 text-[13.5px] leading-[1.7] text-secondary [&_p]:m-0">
          {children}
        </div>
      </div>
    </aside>
  );
}

function Quote({ children }: { children: ReactNode }) {
  return (
    <p className="relative rounded-xl border border-line/80 bg-subtle py-2.5 pl-4 pr-3.5 font-medium leading-relaxed text-ink">
      <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full bg-gain-action/80" aria-hidden="true" />
      {children}
    </p>
  );
}

function Tip({ title = 'Tip', children }: { title?: string; children: ReactNode }) {
  return <Callout tone="tip" title={title}>{children}</Callout>;
}

function Note({ title = 'Note', children }: { title?: string; children: ReactNode }) {
  return <Callout tone="note" title={title}>{children}</Callout>;
}

function Warn({ title = 'Warning', children }: { title?: string; children: ReactNode }) {
  return <Callout tone="warn" title={title}>{children}</Callout>;
}

function Danger({ title = 'Stop', children }: { title?: string; children: ReactNode }) {
  return <Callout tone="danger" title={title}>{children}</Callout>;
}

function Steps({ items }: { items: ReactNode[] }) {
  return (
    <ol className="m-0 list-none space-y-4 p-0">
      {items.map((item, i) => (
        <li key={i} className="relative flex items-start gap-4">
          {i < items.length - 1 ? (
            <span
              className="absolute left-3 top-7 bottom-[-16px] w-px bg-line"
              aria-hidden="true"
            />
          ) : null}
          <span className="relative z-[1] mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-semibold tabular-nums text-on-primary shadow-[0_1px_2px_rgba(15,23,42,0.2)]">
            {i + 1}
          </span>
          <div className="min-w-0 flex-1 rounded-xl bg-subtle px-3.5 py-2.5 text-[13.5px] leading-[1.7] text-secondary">
            {item}
          </div>
        </li>
      ))}
    </ol>
  );
}

function Grid({ headers, rows }: { headers: string[]; rows: string[][] }) {
  const twoCol = headers.length === 2;
  return (
    <div className="w-full overflow-hidden rounded-xl border border-line/90 bg-surface shadow-[0_1px_2px_rgba(15,23,42,0.04)]">
      <table className={`w-full border-collapse text-left text-[13.5px] ${twoCol ? 'table-fixed' : ''}`}>
        {twoCol ? (
          <colgroup>
            <col className="w-[36%]" />
            <col />
          </colgroup>
        ) : null}
        <thead>
          <tr className="border-b border-line bg-subtle">
            {headers.map((h) => (
              <th
                key={h}
                className="px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted sm:px-6"
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line last:border-0 even:bg-subtle">
              {row.map((cell, j) => (
                <td
                  key={j}
                  className={`px-5 py-3.5 align-top leading-[1.65] break-words sm:px-6 ${
                    j === 0 ? 'font-semibold text-ink' : 'text-secondary'
                  }`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Sub({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3.5">
      <h4 className="flex items-center gap-2 text-[14px] font-semibold tracking-tight text-ink">
        <span className="h-1.5 w-1.5 rounded-full bg-gain-action" aria-hidden="true" />
        {title}
      </h4>
      <div className="flex flex-col gap-3.5 text-[13.5px] leading-[1.7] text-secondary">{children}</div>
    </div>
  );
}

export function buildGuide(broker: BrokerType, linked: boolean): { name: string; sections: GuideSection[] } {
  const name = BROKER_NAME[broker];
  const isAngel = broker === 'angle_one';
  const isTradex = broker === 'tradex';
  const isBear = broker === 'bear_street';
  const isFirstock = broker === 'firstock';
  const isFivePaisa = broker === 'fivepaisa';
  const isTotp = isAngel || isFirstock || isFivePaisa;

  const connectFields = isBear
    ? [
        ['API Key', 'GLOBE CAPITALS / ODIN API key. Not your Mintzy key.'],
        ['User ID', 'GLOBE CAPITALS login user id.'],
        ['Password', 'GLOBE CAPITALS password. Use the eye icon to check it.'],
        ['Registered mobile number', 'The number on the GLOBE CAPITALS account. Required. This is the number itself, not an SMS OTP.'],
      ]
    : isTradex
      ? [
          ['Access Key / App Key / JWT 1', 'First TradeX token. Spaces and line breaks are stripped on paste.'],
          ['Client ID / User ID', 'Your TradeX client id.'],
          ['Access Secret / Secret Key / JWT 2', 'Second TradeX token. Do not wrap it in quotes.'],
        ]
      : isFivePaisa
        ? [
            ['User Key', 'From xstream.5paisa.com: your API app (non-algo) shows it. 5paisa’s docs also call it the App Key. Not your Mintzy key.'],
            ['Client Code', 'Your 5paisa client code.'],
            ['Encryption Key', 'From the same Xstream app page. Use the eye icon to check it.'],
            ['User ID (Xstream app)', 'The app\'s User ID from the same page (not your client code).'],
            ['PIN (next screen)', 'The 6-digit PIN you log in to 5paisa with (sometimes called MPIN), entered with the TOTP. Used for this login only; Mintzy never stores it.'],
          ]
      : isFirstock
        ? [
            ['API Key', 'Firstock API key. Not your Mintzy key.'],
            ['Client Code', 'Your Firstock client code (also the Firstock user id).'],
            ['Password', 'Your Firstock password. Use the eye icon to check it.'],
            ['Vendor Code', 'Your Firstock vendor code (e.g. AB1234_API). Required.'],
          ]
        : [
            ['API Key', 'Angel SmartAPI app key from the Angel developer portal. Not your Mintzy key.'],
            ['Client Code', 'Your Angel One client code.'],
            ['Password / PIN', 'The PIN you use with SmartAPI.'],
          ];

  const startLive = isTradex
    ? 'TradeX starts live the moment you press Start Trading. There is no simulation phase and no later switch.'
    : `${name} always starts in simulation. The engine then switches itself to live — you do not press a second button. While it is simulating, status shows Simulating and a Simulation badge. After the switch, a green Live trading divider appears in the logs and new rows are untagged.`;

  const sections: GuideSection[] = [
    {
      id: 'intro',
      title: 'What this app is',
      body: (
        <>
          <p>
            <strong>Mintzy Plugin</strong> is the Windows desktop terminal for automated equity trading through <strong>{name}</strong>.
            You sign in with a Mintzy API key. The key already knows your broker — you never pick Angel One, TradeX, or GLOBE CAPITALS in a dropdown.
          </p>
          <p>Once connected, the app can:</p>
          <ul>
            <li>Run a saved or one-off strategy against NSE cash symbols.</li>
            <li>Show live P&amp;L, a session chart, and a full trade log.</li>
            <li>Keep every session so you can reopen logs, download CSV, and compute performance on this computer.</li>
            <li>Save strategies (symbols, capital, stop-loss, candle, leverage) and reuse them.</li>
          </ul>
          <p>
            This guide is written only for <strong>{name}</strong>. Steps and errors that belong to other brokers are hidden.
          </p>
          {!linked && (
            <Warn>
              <p>Your Mintzy account currently has no broker linked. Sign out, get a key onboarded for {name} from mintzy.in, and sign in again before you try to connect.</p>
            </Warn>
          )}
        </>
      ),
    },
    {
      id: 'need',
      title: 'What you need',
      body: (
        <>
          <ul>
            <li>Mintzy Plugin installed on Windows (updates only work in the installed app, not a browser preview).</li>
            <li>A <strong>Mintzy API key</strong> from mintzy.in — this signs you into the app.</li>
            <li>Your <strong>{name} credentials</strong> (below) when you start a session.</li>
            <li>Internet access to Mintzy and to {name}.</li>
          </ul>
          <Danger>
            <p>{isFivePaisa ? 'The Mintzy key and your 5paisa PIN, User Key and Encryption Key are secrets.' : `The Mintzy key and ${name} password are secrets.`} Do not share them. Logging out removes the Mintzy key from this computer. It does not flatten open positions at {name}.</p>
          </Danger>
        </>
      ),
    },
    ...(isFivePaisa && linked
      ? [{
          id: 'fivepaisa-setup',
          title: '5paisa setup (once)',
          body: <FivePaisaSetup />,
        }]
      : []),
    {
      id: 'signin',
      title: 'Sign in',
      body: (
        <>
          <p>This is the first screen. There is only one field.</p>
          <Steps
            items={[
              'Open Mintzy Plugin.',
              'Click API Key and paste the key from mintzy.in. Characters show as dots.',
              'Use the eye icon if you need to confirm the paste. Click it again to hide the key.',
              'Click Continue. The button shows Verifying… while Mintzy checks the key.',
              'On success you land on Dashboard. The key stays on this computer until you log out.',
            ]}
          />
          <Tip>
            <p>If you do not have a key, use “Get one from your Mintzy account” under Continue. That opens mintzy.in.</p>
          </Tip>
          <Sub title="If sign-in fails">
            <Grid
              headers={['What you see', 'What to do']}
              rows={[
                ['Please enter your API key', 'The field was empty. Paste the full key.'],
                ['Invalid API key. Check your key and try again.', 'Copy again from mintzy.in. No spaces, no quotes. Keys fail after they are rotated.'],
                ['Your Mintzy session has expired. Please re-enter your API key.', 'The saved session is dead. Paste the key again.'],
                ['Could not reach Mintzy. Check your internet connection and try again.', 'Offline, captive Wi-Fi, or a firewall. Connect and retry.'],
                ['Login screen after a restart', 'The stored token could not be read. Sign in once more.'],
              ]}
            />
          </Sub>
        </>
      ),
    },
    {
      id: 'shell',
      title: 'The window',
      body: (
        <>
          <p>After sign-in every page shares the same shell.</p>
          <Grid
            headers={['Area', 'What it is']}
            rows={[
              ['Sidebar', 'Mintzy mark, Dashboard, Launch Terminal, Documentation, Settings. Your name, email, and Log out at the bottom.'],
              ['Title bar', 'Name of the current page and a one-line description.'],
              ['Main pane', 'The page itself. Dashboard, docs, and settings scroll here. Launch Terminal has its own inner session rail.'],
            ]}
          />
          <Sub title="Sidebar">
            <ul>
              <li>The open page is green, with a short bar on the left edge.</li>
              <li>Pin it open with the chevron, or collapse it to icons. Hover a collapsed rail to peek labels — icons do not jump.</li>
              <li>A green <strong>Live</strong> mark on Launch Terminal means a {name} session is trading, even when you are on another page.</li>
              <li>Log out is the door-arrow next to your name. When the rail is collapsed, the same icon sits under your avatar.</li>
            </ul>
          </Sub>
          <Note>
            <p>Logging out does not stop a live session at {name}. Stop the session in Launch Terminal first if you mean to flatten risk in this app — then still check the {name} book.</p>
          </Note>
        </>
      ),
    },
    {
      id: 'overview',
      title: 'Dashboard · Overview',
      body: (
        <>
          <p>Home screen after sign-in. It answers “how is trading doing, and why?” The header shows your greeting, a live-session pill, your {name} broker and <strong>Updated …</strong>, which reloads everything. The app also refreshes about every 20 seconds and when you bring the window forward. The top bar shows the IST time and whether the NSE regular session is open (exchange holidays are not shown).</p>
          <Sub title="Export to Excel">
            <p><strong>Export to Excel</strong> in the header downloads a workbook named <em>Mintzy-performance-&lt;date&gt;.xlsx</em>. The Summary sheet holds the headline figures, key metrics and records on one printable page; the other sheets hold the daily P&amp;L series, month-over-month comparison, symbols, weekdays and your session history (times in IST). Every column can be filtered and sorted.</p>
          </Sub>
          <Sub title="Live-session pill">
            <p>Green with a pulsing dot: N sessions are trading or simulating. Amber “N ready to trade”: {name} is connected but you have not pressed Start Trading. Grey: nothing is connected. Click it to open the Sessions tab.</p>
          </Sub>
          <Sub title="Net P&L and equity curve">
            <Grid
              headers={['Item', 'Meaning']}
              rows={[
                ['Net P&L · all time', 'Sum of every live trading day. The pill is the return on the first account value Mintzy saw in your logs.'],
                ['This month', `Net P&L for the calendar month, with the change against last month underneath.`],
                ['Equity / Cash in broker', `Latest account value and free cash Mintzy read from ${name}. After you stop a session the last snapshot stays.`],
                ['Equity curve', 'Cumulative P&L day by day. Pick 1M, 3M, 6M, 1Y or All; the curve restarts at ₹0 at the start of the range so you see that period’s result. Hover for each day.'],
                ['Drawdown from peak', 'How far the curve sits below its highest point so far. At ₹0 the account is at a new high.'],
              ]}
            />
          </Sub>
          <Sub title="Charts and breakdowns">
            <Grid
              headers={['Panel', 'What it shows']}
              rows={[
                ['Key metrics', 'Win rate, profit factor, risk : reward, max drawdown, Sharpe ratio and average day. Hover the ⓘ next to each for a one-line definition.'],
                ['Daily P&L', 'One bar per trading day for the last 20, 60 or 120 days. Bars above the line are profit, below are loss.'],
                ['Monthly returns', 'Net P&L for each of the last 12 months. Compare months opens the Month over month tab.'],
                ['Symbols', 'Net P&L per symbol with its win rate. Switch between winners, losers and all.'],
                ['P&L calendar', 'This month’s trading days shaded by result — deeper colour is a bigger day. Use the arrows for earlier months.'],
                ['By weekday', 'Average P&L for each weekday, to spot days that consistently help or hurt.'],
                ['Records', 'Best and worst day, symbol and month, plus longest and current green / red streaks.'],
              ]}
            />
          </Sub>
          <Sub title="If Overview fails">
            <Grid
              headers={['What you see', 'What to do']}
              rows={[
                ['A banner saying figures could not be refreshed', 'The last figures stay on screen. Check internet, then Retry on the banner.'],
                ['Cash is ₹0.00 or looks stale', `Connect a session in Launch Terminal so Mintzy can read ${name} free cash. After market close the last stored figure stays.`],
                ['Charts say they appear after your first trading day', 'There is no live trading history yet. Simulation days do not count.'],
              ]}
            />
          </Sub>
        </>
      ),
    },
    {
      id: 'sessions-tab',
      title: 'Dashboard · Sessions',
      body: (
        <>
          <p>Every {name} session on the account, newest first, 10 per page.</p>
          <Steps
            items={[
              'Open the Sessions tab, or click the live-session pill on Overview.',
              'Filter with All, Live, Ready or Closed — each chip shows how many sessions it holds — or search by strategy name or session ID.',
              'Each row shows the strategy, a short session ID, the start date and time in IST, and a status pill.',
              'Click a row to open that session in Launch Terminal (logs and P&L). Past sessions are read-only.',
              'Click CSV on a row for that session’s logs or tradebook.',
            ]}
          />
          <Grid
            headers={['Status you may see', 'Meaning']}
            rows={[
              ['Trading / Simulating', 'Engine is running.'],
              ['Ready', `${name} is connected; you have not started yet. Opens Configure.`],
              ['Connecting / Awaiting 2FA', 'Login was not finished. Reconnect or delete from History.'],
              ['Stopped / Completed', 'Finished. Open read-only.'],
              ['Abandoned', 'Closed before start. Safe to delete.'],
              ['Expired / Error / Failed', `Dead session. Check logs if any, then start a new one. Confirm positions in the ${name} book.`],
            ]}
          />
          <Sub title="CSV errors">
            <Grid
              headers={['What you see', 'What to do']}
              rows={[
                ['No tradebook or logs are available for this session yet.', 'Nothing stored yet. Wait for the first logs, or the session never traded (abandoned).'],
                ['Could not download the CSV. Please try again.', 'Network or server error. Retry.'],
              ]}
            />
          </Sub>
        </>
      ),
    },
    {
      id: 'mom',
      title: 'Dashboard · Month over month',
      body: (
        <>
          <p>The last 12 calendar months side by side.</p>
          <ul>
            <li>Summary — 12-month net, average month, best and worst month.</li>
            <li>Bar chart — each month’s net P&amp;L above or below zero.</li>
            <li>Comparison table — P&amp;L, relative size, return on the account value at the start of that month, green days out of trading days, and the change against the previous traded month.</li>
            <li>“No trading” — no live (non-simulation) trades that month.</li>
          </ul>
          <p>Months use exactly the same daily figures as “This month” on Overview, so the current month always matches.</p>
        </>
      ),
    },
    {
      id: 'stats',
      title: 'Performance figures',
      body: (
        <>
          <p>
            Every figure is built by the Mintzy gateway from one daily P&amp;L series — the same one behind “This month” — so the numbers always agree with each other.
            For each symbol on each IST day Mintzy takes its latest realised plus unrealised P&amp;L in that session, then adds the symbols up. Simulation (paper) rows never count.
            Figures refresh every few minutes while you trade and again each evening.
          </p>
          <p>A dash means there is not enough live history yet, or no account value was in the logs so a percentage could not be formed.</p>
          <Grid
            headers={['Figure', 'How it is calculated']}
            rows={[
              ['Win rate', 'Green days ÷ (green + red days). Flat days are ignored.'],
              ['Profit factor', 'Total of all green days ÷ total of all red days. Above 1 means the account earns more than it gives back.'],
              ['Risk : reward', 'Average green day ÷ average red day, shown as 1 : x.xx.'],
              ['Average day', 'Net P&L ÷ number of trading days (expectancy).'],
              ['Max drawdown', 'Largest fall of cumulative P&L from an earlier high. The % is of account value at that high (starting capital + P&L so far).'],
              ['Sharpe ratio', 'Average daily return ÷ its standard deviation, × √252. Needs five or more trading days. Sortino uses only down-day volatility.'],
              ['Overall return', 'Net P&L ÷ the first account value in your logs.'],
              ['Best / worst day, symbol, month', 'Highest and lowest net results. A “best” is only shown if it made money, and a “worst” only if it lost.'],
              ['Streaks', 'Longest run of consecutive green or red trading days. Non-trading days do not break a streak.'],
            ]}
          />
          <Sub title="Worked example">
            <p>Three live days with ₹1,00,000 starting capital: Monday +₹2,000, Tuesday −₹500, Wednesday +₹1,000. Win rate 2/3 = 66.7%. Profit factor 3,000 ÷ 500 = 6.00. Risk : reward 1,500 ÷ 500 = 1 : 3.00. The curve peaks at ₹2,000 then falls to ₹1,500, so max drawdown is ₹500 — 0.49% of ₹1,02,000. Overall return is 2.5%.</p>
          </Sub>
          <Tip>
            <p>Click Updated … on the Dashboard after a session stops to pull the latest figures straight away.</p>
          </Tip>
        </>
      ),
    },
    {
      id: 'terminal',
      title: 'Launch Terminal',
      body: (
        <>
          <p>The {name} trading workspace. Left: session rail. Centre: connect, configure, live dashboard, or saved strategies.</p>
          <Sub title="Session rail">
            <ul>
              <li><strong>New session</strong> (plus) — start {name} login.</li>
              <li><strong>Saved strategies</strong> (bookmark) — create, edit, delete, or quick-start a stored config.</li>
              <li><strong>Live</strong> — trading or simulating now (green Live or amber Sim).</li>
              <li><strong>History</strong> — finished sessions. Click to open read-only. Hover a row for the trash icon.</li>
              <li>The rail collapses automatically when you enter a live dashboard. Re-open it with the panel icon.</li>
            </ul>
          </Sub>
          <Sub title="Empty state">
            <p>“Ready to trade” with a New session button appears when nothing is selected. That button and the plus in the rail do the same thing.</p>
          </Sub>
          <Warn>
            <p>A Live session is working right now. Deleting it or stopping it is a trading action. Only delete History you no longer need — CSV for that session will no longer download from here.</p>
          </Warn>
          <Sub title="If the list fails">
            <Grid
              headers={['What you see', 'What to do']}
              rows={[
                ['Could not load your sessions', 'List request failed. Check internet. The rail may stay empty until it succeeds.'],
                ['This session has no ID and cannot be opened.', 'Broken record. Start a new session instead of that row.'],
                ['Could not delete the session. Please try again.', 'Retry. If it is still trading, Stop it from the live dashboard first.'],
              ]}
            />
          </Sub>
        </>
      ),
    },
    {
      id: 'connect',
      title: `Connect ${name}`,
      body: (
        <>
          <p>
            Press New session. The form is locked to <strong>{name}</strong> because that is the broker on your Mintzy key.
          </p>
          {isBear && (
            <p>
              GLOBE CAPITALS authenticates in <strong>one step</strong>. Fill all four fields and Continue. You go straight to Configure Session — there is no TOTP page.
            </p>
          )}
          {isTradex && (
            <p>
              TradeX authenticates in <strong>one step</strong>. Paste both tokens and Continue. You go straight to Configure Session — there is no TOTP page.
            </p>
          )}
          {isAngel && (
            <p>
              Angel One is two steps: these credentials, then a 6-digit TOTP from your Angel authenticator.
            </p>
          )}
          {isFivePaisa && (
            <p>
              5paisa is two steps: these credentials, then a 6-digit TOTP from the authenticator app linked to your 5paisa account. TOTP must be turned on for your 5paisa account, and your Xstream app must have the static IP Mintzy gave you.
            </p>
          )}
          {isFirstock && (
            <p>
              Firstock is two steps: these credentials (including vendor code), then a 6-digit TOTP from your Firstock authenticator.
            </p>
          )}
          <Grid headers={['Field', 'What to enter']} rows={connectFields} />
          {isBear && (
            <Note>
              <p>The registered mobile number is sent as second-factor in the same request (source WEBAPI). A wrong number, or leaving it blank, is the usual reason login fails. This is not an SMS one-time code.</p>
            </Note>
          )}
          {isTradex && (
            <Note>
              <p>Do not wrap tokens in quotes. If a copy includes line breaks, the app removes whitespace before sending.</p>
            </Note>
          )}
          <p>Cancel returns to Ready to trade without keeping a finished login. A rejected attempt may still leave a Connecting row in History — delete it if you do not need it.</p>
          <Sub title="If connect fails">
            <Grid
              headers={['What you see', 'What to do']}
              rows={[
                ['No broker is linked to your Mintzy account…', `The Mintzy key has no broker claim. Sign out, get a key onboarded for ${name}, sign in again.`],
                ['Fill in all fields', 'Every field on this form is required.'],
                ...(isBear
                  ? [['Registered mobile number is required for GLOBE CAPITALS', 'Enter the mobile number registered on the GLOBE CAPITALS account.']]
                  : []),
                [`Broker rejected the credentials…`, `Recheck every ${name} field. Caps, extra spaces, and an old password are the usual causes.`],
                ['Could not verify your credentials. Please try again.', `Mintzy could not complete the ${name} login. Retry. If it keeps failing, ${name} or the plugin engine may be down.`],
                ['This broker session expired. Go back and connect your credentials again.', `The plugin session timed out. New session → log in to ${name} again.`],
                ['The trading engine is temporarily unavailable…', 'Plugin VM or gateway returned a server error. Wait, then retry once — do not spam New session.'],
                ['Could not reach Mintzy…', 'No network path to the gateway. Fix connectivity, then Continue again.'],
                ...(isAngel
                  ? [
                      ['Invalid Angel One API key…', 'Use the SmartAPI app key, not the Mintzy key and not the client code.'],
                      ['Broker rejected the credentials. Recheck client code and PIN…', 'Angel invalid client/password (including AB1001–AB1003). Confirm in the Angel app, then retry.'],
                    ]
                  : []),
              ]}
            />
          </Sub>
        </>
      ),
    },
  ];

  if (isTotp) {
    sections.push({
      id: 'totp',
      title: `${name} TOTP`,
      body: (
        <>
          <p>
            After credentials are accepted you must enter the <strong>6-digit TOTP</strong> from the {name} authenticator.
            Codes rotate about every 30 seconds — always use a fresh one. Verify stays disabled until six digits are entered.
          </p>
          {isFivePaisa && (
            <p>
              For 5paisa this screen also asks for your <strong>5paisa PIN</strong>. It is sent with the TOTP for this login only and never stored.
            </p>
          )}
          <Steps
            items={[
              'Open the authenticator for this client (not some other app’s TOTP).',
              'Type the six digits into the large field. Letters are rejected automatically.',
              'Click Verify. On success, Mintzy may show free cash, then Configure Session opens.',
              'Back returns to Connect Broker. You will need to connect again.',
            ]}
          />
          <Danger>
            <p>If the code is wrong or expired you see:</p>
            <Quote>Invalid or expired TOTP. Wait for a new code in your authenticator and try again.</Quote>
            <p>The field clears so you cannot resubmit a used code. Wait for the next code and type it immediately.</p>
          </Danger>
          <Grid
            headers={['What you see', 'What to do']}
            rows={[
              ['Enter a 6-digit code', 'Exactly six numbers.'],
              ['Invalid or expired TOTP…', 'Wait for the next code. Confirm you are on the correct authenticator for this client.'],
              ['Broker rejected the login code…', `The broker rejected the TOTP or the earlier credentials. Confirm those fields, then a brand-new TOTP.`],
              ['Broker authentication failed…', 'Start over from Connect Broker if a new TOTP still fails.'],
              ['This broker session expired…', 'Too much time passed. Back → connect again → new TOTP.'],
            ]}
          />
        </>
      ),
    });
  }

  sections.push(
    {
      id: 'configure',
      title: 'Configure and start',
      body: (
        <>
          <p>After {name} is connected{isTotp ? ' and TOTP is verified' : ''}, set the session then start.</p>
          <Grid
            headers={['Control', 'What it does']}
            rows={[
              ['Saved strategy', 'Pick one to fill the form and its leverage. “Configure manually” starts blank.'],
              ['Candle interval', '1m, 5m, 15m, or 75m. This is the bar the strategy reads.'],
              ['Strategy', 'Stoppage Reversal (A) or Exposure Expansion (B).'],
              ['Use available broker cash', `On by default. Trades draw from ${name} balance. Each symbol’s capital is a cap, not a second wallet.`],
              ['Symbols', 'NSE cash names from the list (e.g. HDFCBANK). Capital in rupees must be > 0. Stop-loss is a percent (default 5). Each symbol once.'],
              ['Leverage 1–5×', 'Only on a saved strategy. Select it, set the multiplier, press Apply, then Start. You cannot attach leverage to a one-off form until that layout is saved.'],
              ['Start summary', 'Shows how many symbols will start (manual + auto alphas from some saved strategies) and total allocation.'],
              ['Start Trading', 'Sends the session to the engine.'],
              ['Abandon session', `Closes this ${name} login without starting. Confirm in the dialog.`],
            ]}
          />
          <p>{startLive}</p>
          <p>Back on this screen returns to {isTotp ? 'the TOTP step' : `Connect ${name}`}.</p>
          <Warn>
            <p>You cannot abandon a session that is already trading. Use Stop on the live dashboard.</p>
          </Warn>
          <Sub title="If start fails">
            <Grid
              headers={['What you see', 'What to do']}
              rows={[
                ['Add at least one stock', 'Add a symbol with capital, or pick a saved strategy that already has symbols / alphas.'],
                ['Fill all symbol and capital fields', 'Every row needs a ticker and a capital amount.'],
                ['Capital must be > 0', 'Positive rupees. Zero and blank are rejected.'],
                ['Stop loss must be > 0', 'Percent greater than 0.'],
                ['Each stock can only be added once', 'Remove the duplicate ticker.'],
                ['Select a saved strategy to set leverage.', 'Save the layout first, or pick one from the dropdown, then Apply.'],
                ['Could not update leverage…', 'Retry Apply, or set leverage under Saved strategies.'],
                ['Could not start trading…', `Confirm symbols, capital, and that the ${name} session is still connected.`],
                ['This strategy has no symbols to start with.', 'Edit the saved strategy and add at least one symbol.'],
                ['This session is already trading…', 'Abandon is blocked. Use Stop.'],
                ['Could not close this session…', 'Retry Abandon, or delete a leftover row from History.'],
                ['This broker session expired…', `Plugin session died before start. New session → connect ${name} again.`],
                ['Search produces no symbol', 'Only the supported NSE cash list is searchable. Use the exchange code (HCLTECH, not “HCL”).'],
              ]}
            />
          </Sub>
        </>
      ),
    },
    {
      id: 'saved',
      title: 'Saved strategies',
      body: (
        <>
          <p>Launch Terminal → bookmark. Strategies belong to your Mintzy account and are reused when you start a {name} session.</p>
          <Sub title="List cards">
            <ul>
              <li>Name, description, badges (manual symbols, auto alphas, strategy, candle, leverage).</li>
              <li><strong>View / Edit</strong> — open the editor, then Update strategy.</li>
              <li><strong>Quick Start</strong> — only when a {name} session is already connected (you are on Configure). Starts immediately.</li>
              <li><strong>Delete</strong> — confirm; it cannot be undone.</li>
            </ul>
          </Sub>
          <Sub title="Create one">
            <Steps
              items={[
                'Launch Terminal → Saved strategies → New strategy.',
                'Name (required), optional description.',
                'Candle, strategy, broker-cash toggle.',
                'Manual allocation: Add, pick a symbol from search, capital, stop-loss %. Repeat as needed.',
                'Save strategy. Toast: “Strategy saved”. The editor stays open so you can Apply leverage 1–5×.',
              ]}
            />
          </Sub>
          <Note>
            <p>Accounts have a maximum number of saved strategies. If you hit it, delete one you do not need, then save again.</p>
          </Note>
          <Grid
            headers={['What you see', 'What to do']}
            rows={[
              ['List failed to load', 'Retry on the screen. Check internet.'],
              ["You've reached the maximum number of saved strategies…", 'Delete an unused strategy, then save.'],
              ['Could not save the strategy…', 'Check name and that every symbol row is valid, then retry.'],
              ['Could not delete the strategy…', 'Retry. If it is selected on Configure, pick Configure manually first.'],
              ['Could not start trading from this strategy…', `Connect a ${name} session first, then Quick Start — or start from Configure.`],
              ['Quick Start is missing', 'No session is connected. New session → connect → then the button appears.'],
            ]}
          />
        </>
      ),
    },
    {
      id: 'live',
      title: 'Live session and Stop',
      body: (
        <>
          <p>After Start Trading you get free cash, status, last update time, CSV, and — only while live — Stop.</p>
          <Grid
            headers={['Control', 'What it does']}
            rows={[
              ['Stop', 'Graceful. The engine stops taking new positions and winds the session down. Confirm in the dialog. Toast: “Session stopped”.'],
              ['CSV', 'Downloads stored logs (live) or prefers Mongo logs for past sessions when the VM tradebook is gone.'],
            ]}
          />
          <p>The top panel always shows the whole session. The line under it reports the engine, prices, working orders and locked stocks. Click a count to see the stocks behind it.</p>
          <ul>
            <li><strong>Positions</strong> shows every stock on one board. Real positions are coloured tiles: green is profit, red is loss, and a stronger colour means a larger amount. Simulation results are listed separately below and are not part of your P&amp;L. Point at an open stock to exit it. Switch to Table for booked and open figures. The order refreshes every 15 seconds, but never while you are pointing at the list.</li>
            <li><strong>Chart</strong> shows P&amp;L over the day for all stocks: while the simulation runs there is only the Simulation chart. Once live trading starts, the Live chart appears above it, each on its own scale. Choose Candle for 1, 3, 5 or 15 minute candles. Click a stock in Positions to open its chart, with its orders and alerts beside it.</li>
            <li><strong>Working orders</strong> lists orders still waiting at {name}.</li>
          </ul>
          <p>Status you may see: Trading, Simulating, Ready, Stopped, Completed, Abandoned, Expired, Error / Failed, Connecting. <strong>Reconnecting…</strong> means the app lost the plugin feed and is retrying — leave the window open.</p>
          <p>Past sessions stay readable (logs, P&amp;L, CSV). Stop buttons are hidden. After market close, last recorded P&amp;L stays on screen.</p>
          <Danger>
            <p>There is no Force stop. It ended the session without closing the {name} book and left live positions open. If Stop does not finish, contact support and check {name} for open positions; do not leave them.</p>
          </Danger>
          <Grid
            headers={['What you see', 'What to do']}
            rows={[
              ['Reconnecting…', `Wait. If it never recovers, Stop, then check ${name}.`],
              ['Could not stop the session. It may still be running.', `Retry Stop. If it stays live, contact support and check ${name} for open positions.`],
              ['Status Error / Failed', `Engine aborted. Read the last log rows, download CSV if present, start a new session. Do not assume positions are flat — check ${name}.`],
              ['Session expired', `Plugin session is gone. You cannot resume it. Connect a new session. Positions at ${name} are independent.`],
            ]}
          />
        </>
      ),
    },
    {
      id: 'logs',
      title: 'Trade logs',
      body: (
        <>
          <p>Each row is a fill or status update from the {name} session. Times are IST. The newest row is on top; click “Newest first” to flip the order. Filter by stock, or by live and simulation.</p>
          <ul>
            <li><strong>Sim</strong> badge — simulation row. Kept for history. Performance tiles ignore them.</li>
            <li>Untagged rows under the green <strong>Live trading</strong> heading are live {name} fills.</li>
            <li>Signal and action are pills (including wait). Quantity is kept through the sim→live handoff — a zero from the engine is not treated as a fill.</li>
            <li>P&amp;L, capital, change, and return follow that row’s snapshot.</li>
          </ul>
          {isTradex && (
            <p>TradeX has no simulation phase, so you should not see a Sim badge or Live trading divider unless older mixed data is present.</p>
          )}
          <p>Empty state: “No trades yet” / “Executed trades will appear here as the engine runs.”</p>
          <Grid
            headers={['What you see', 'What to do']}
            rows={[
              ['No trades yet for a long time', `Confirm status is Trading or Simulating, the candle has elapsed, and ${name} can see the symbols. If Failed, stop and start again.`],
              ['Quantity is — or 0 on a fill', 'Wait rows and some engine zeros are not fills. Check Signal / Action. After sim→live, quantity is carried forward on purpose.'],
              ['CSV says no tradebook or logs yet', 'Nothing stored. Wait for rows, or the session was abandoned before start.'],
            ]}
          />
        </>
      ),
    },
    {
      id: 'pnl',
      title: 'Live P&L chart',
      body: (
        <>
          <p>Line and candle views both plot <strong>session P&amp;L</strong>, not {name} market candles. Axis and hover use the same IST 12-hour clock. Zoom and pan stay inside the data you have.</p>
          <ul>
            <li>Click a stock in Positions, or use the dropdown to combine several. The figures above the chart follow that choice; the session total at the top does not.</li>
            {isTradex
              ? <li>The series is live P&amp;L from the start of the session.</li>
              : <li>After simulation hands off to live, the chart can include the simulation path. The log divider is the same moment.</li>}
            <li>Expand (maximize) opens the chart full window. Escape or minimize leaves it.</li>
            <li>After market close the last recorded figures stay.</li>
          </ul>
          <p>If the chart is empty, there is no P&amp;L sample yet — same as an empty log table.</p>
        </>
      ),
    },
    {
      id: 'settings',
      title: 'Settings and updates',
      body: (
        <>
          <p>Only in the installed Windows app. A browser preview shows “Desktop settings are only available in the installed app.”</p>
          <Grid
            headers={['Setting', 'What it does']}
            rows={[
              ['Auto-launch on startup', 'Open Mintzy when you log into Windows. Toast confirms the change.'],
              ['Minimize to tray', 'Close (X) hides in the tray. Click the tray icon to reopen. Off: X fully quits.'],
              ['Desktop notifications', 'System alerts for updates and important events.'],
              ['Check for updates', 'Asks GitHub for a newer installer. When downloaded: Restart and Install Now, or Install now here.'],
              ['About', 'Installed version and a link to billing on mintzy.in.'],
            ]}
          />
          <Grid
            headers={['What you see', 'What to do']}
            rows={[
              ['Could not update the startup / tray / notification setting.', 'Retry the toggle as the Windows user who installed the app.'],
              ['Updates are only available in the installed app.', 'Dev / unpackaged builds cannot auto-update. Use the released installer.'],
              ['Could not check for updates…', 'Need network access to GitHub releases. Retry later.'],
              ['No update package was found.', 'Release assets are not up yet. Wait, or download the installer from Mintzy.'],
              ['The update file could not be verified.', 'Checksum failed. Retry later; do not install a partial download.'],
              ['Could not install the update…', 'Quit fully (tray → quit if needed), reopen, then Install now.'],
            ]}
          />
        </>
      ),
    },
    {
      id: 'flows',
      title: 'Common flows',
      body: (
        <>
          <Sub title="From zero to a live session">
            <Steps
              items={[
                'Sign in with the Mintzy API key.',
                'Optional: Launch Terminal → Saved strategies → New strategy → Save, then Apply leverage.',
                `New session → enter ${name} credentials → Continue.` + (isTotp ? ' Enter TOTP → Verify.' : ''),
                'Configure (or pick the saved strategy) → Start Trading.',
                'Watch logs and P&L. Stop when you are done. Check the ' + name + ' book after you stop.',
              ]}
            />
          </Sub>
          <Sub title="Reopen a past session">
            <p>Dashboard → Sessions → click the row, or Launch Terminal History → click the row. Read-only: logs, chart, CSV. No Stop.</p>
          </Sub>
          <Sub title="Log out">
            <p>Sidebar footer → log out icon. Sign-in screen returns. Live {name} positions are not closed by this.</p>
          </Sub>
        </>
      ),
    },
    {
      id: 'errors',
      title: 'Errors anywhere',
      body: (
        <>
          <p>The app never shows stack traces or HTTP status jargon. If something still fails, match the sentence on screen.</p>
          <Grid
            headers={['What you see', 'What to do']}
            rows={[
              ['Your session expired. Please sign in again.', `Mintzy JWT expired. Paste the API key again, then reconnect ${name}.`],
              ["You don’t have permission to do that.", 'This action is not allowed for the account. Use the Mintzy key that owns the session.'],
              ["We couldn't find what you were looking for.", 'Session, tradebook, or resource is gone. Refresh the session list.'],
              ['Our servers are temporarily unavailable…', 'Gateway or plugin returned 5xx. Wait, then retry the same action once.'],
              ['Could not reach Mintzy…', 'Offline, DNS, or firewall. Live dashboard shows Reconnecting… until the feed is back.'],
              ['Something went wrong. Please try again.', `Generic fallback. Retry once. If it repeats on connect, recheck the ${name} fields.`],
              ['Unable to connect to the Plugin terminal…', `Desktop shell lost the page. Retry. If it mentions a broker session expired, log into ${name} here again.`],
              ["You're sent back to login suddenly", 'Mintzy session expired. Sign in again. A fresh session lasts up to 24 hours.'],
            ]}
          />
          <p>
            Still stuck: confirm in the {name} book whether orders are live, then contact Mintzy with the session id from Dashboard → Sessions (never send your API key).
          </p>
        </>
      ),
    },
    {
      id: 'faq',
      title: 'Questions',
      body: (
        <>
          <Sub title="Where do I get an API key?">
            <p>mintzy.in. The sign-in screen links there. The key decides that this install talks to {name}.</p>
          </Sub>
          <Sub title="Can I switch broker in the app?">
            <p>No. Get a different Mintzy key onboarded for the other broker.</p>
          </Sub>
          <Sub title="Why is performance a dash?">
            <p>No live (non-simulation) trades yet, or the first load of history is still running. Open Dashboard again after a finished session; later visits use the local cache.</p>
          </Sub>
          <Sub title="Why don’t Month over month and This month match?">
            <p>This month is the gateway aggregate. Month tiles are summed from live session logs on this computer (simulation skipped). They can disagree.</p>
          </Sub>
          <Sub title="Does logging out stop trading?">
            <p>No. Stop in Launch Terminal, then confirm in {name}.</p>
          </Sub>
        </>
      ),
    },
    {
      id: 'glossary',
      title: 'Glossary',
      body: (
        <Grid
          headers={['Term', 'Meaning']}
          rows={[
            ['Mintzy API key', 'Signs you into this app. Also locks the broker to ' + name + '.'],
            ['Session', 'One run: connect ' + name + ', start a strategy, record trades and P&L.'],
            ['Live session', 'Trading right now.'],
            ['Simulation', isTradex ? 'Not used on TradeX start. Other brokers may still show older Sim rows.' : 'Practice path before live. Sim rows are tagged Sim and ignored by performance tiles.'],
            ['TOTP', isTotp ? '6-digit authenticator code, second login step.' : 'Not used for ' + name + ' login in this app.'],
            ['P&L', 'Profit and loss for the session or the row.'],
            ['Equity', 'Account value including open positions.'],
            ['Free cash', 'Cash available at ' + name + ' for trading.'],
            ['Saved strategy', 'Reusable symbols, capital, stop-loss, candle, strategy, leverage.'],
            ['Leverage', '1×–5× scale stored on a saved strategy.'],
            ['Candle', 'Bar length the strategy reads: 1m, 5m, 15m, 75m.'],
            ['Stop-loss', 'Percent move that should close a trade to limit a loss.'],
            ['Tradebook / CSV', 'Downloadable record of the session.'],
            ['Drawdown', 'Largest drop from a peak on the equity path.'],
            ['Win rate', 'Share of trading days that finished green.'],
          ]}
        />
      ),
    },
  );

  return { name, sections };
}
