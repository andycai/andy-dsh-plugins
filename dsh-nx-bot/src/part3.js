    const PALETTE = ['#7c5cff', '#2f80ed', '#00a3a3', '#27ae60', '#f2994a', '#eb5757', '#d6409f', '#9b51e0', '#56ccf2', '#f2c94c']

    // --- little animal portraits -------------------------------------------------
    //
    // Drawn rather than shipped as images: one 64×64 SVG per animal, flat pastel
    // colours, big eyes and a small smile, so every avatar stays crisp at 20px or
    // 200px and follows the theme's own background. The ids and tile colours are
    // mirrored in lib/store.js, which is what the Host stores.

    /** Two dark eyes with one highlight each. */
    function eyes(cx1, cx2, cy, r = 3) {
      return [
        h('ellipse', { cx: cx1, cy, rx: r, ry: r * 1.24, fill: '#2f2b3a' }),
        h('circle', { cx: cx1 - r * 0.3, cy: cy - r * 0.45, r: Math.max(0.8, r * 0.32), fill: '#ffffff' }),
        h('ellipse', { cx: cx2, cy, rx: r, ry: r * 1.24, fill: '#2f2b3a' }),
        h('circle', { cx: cx2 - r * 0.3, cy: cy - r * 0.45, r: Math.max(0.8, r * 0.32), fill: '#ffffff' }),
      ]
    }

    /** Two soft pink cheeks. */
    function blush(y = 36) {
      return [
        h('ellipse', { cx: 18, cy: y, rx: 4.2, ry: 2.4, fill: '#f3a9b8', opacity: 0.55 }),
        h('ellipse', { cx: 46, cy: y, rx: 4.2, ry: 2.4, fill: '#f3a9b8', opacity: 0.55 }),
      ]
    }

    /** A small closed smile. */
    function smile(y = 38, width = 5) {
      return h('path', {
        d: 'M' + (32 - width) + ' ' + y + 'q' + width + ' ' + (width * 0.74) + ' ' + (width * 2) + ' 0',
        fill: 'none', stroke: '#3b3546', strokeWidth: 1.5, strokeLinecap: 'round',
      })
    }

    /** A muzzle patch. */
    function muzzle(fill) {
      return h('ellipse', { cx: 32, cy: 39, rx: 10.5, ry: 8, fill })
    }

    /** The animal portraits. */
    const ANIMALS = [
      {
        id: 'octopus', bg: '#e6e1ff',
        name: { en: 'Octopus', zh: '章鱼' },
        render: () => [
          h('circle', { cx: 20, cy: 43, r: 5, fill: '#a796ea' }),
          h('circle', { cx: 45, cy: 42, r: 4.6, fill: '#b9a7f2' }),
          h('circle', { cx: 28, cy: 47, r: 5, fill: '#b9a7f2' }),
          h('circle', { cx: 37, cy: 47, r: 5, fill: '#a796ea' }),
          h('ellipse', { cx: 32, cy: 30, rx: 17, ry: 15.5, fill: '#b9a7f2' }),
          h('ellipse', { cx: 24, cy: 20, rx: 5, ry: 3, fill: '#ffffff', opacity: 0.22 }),
          ...eyes(25, 39, 29, 3.1),
          ...blush(35),
          smile(37.5, 5),
        ],
      },
      {
        id: 'cat', bg: '#dce9ff',
        name: { en: 'Cat', zh: '小猫' },
        render: () => [
          h('path', { d: 'M17 25 L19 10 L31 18 Z', fill: '#c7d8f2', stroke: '#c7d8f2', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M47 25 L45 10 L33 18 Z', fill: '#c7d8f2', stroke: '#c7d8f2', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M20 21 L21.5 14 L27 18 Z', fill: '#f5b9c8' }),
          h('path', { d: 'M44 21 L42.5 14 L37 18 Z', fill: '#f5b9c8' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#fff8ec' }),
          h('path', { d: 'M13 31 L21 32 M13 36 L21 35', stroke: '#d9c6b0', strokeWidth: 1.1, strokeLinecap: 'round' }),
          h('path', { d: 'M51 31 L43 32 M51 36 L43 35', stroke: '#d9c6b0', strokeWidth: 1.1, strokeLinecap: 'round' }),
          ...eyes(25, 39, 30, 3.1),
          h('path', { d: 'M30 35h4l-2 2.5z', fill: '#e88fa2' }),
          ...blush(36),
          smile(39, 4.4),
        ],
      },
      {
        id: 'fox', bg: '#ffe8d6',
        name: { en: 'Fox', zh: '狐狸' },
        render: () => [
          h('path', { d: 'M15 24 L18 9 L31 18 Z', fill: '#e9834b', stroke: '#e9834b', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M49 24 L46 9 L33 18 Z', fill: '#e9834b', stroke: '#e9834b', strokeWidth: 2, strokeLinejoin: 'round' }),
          h('path', { d: 'M18 20 L19 13 L26 18 Z', fill: '#f7c4a3' }),
          h('path', { d: 'M46 20 L45 13 L38 18 Z', fill: '#f7c4a3' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#f6a765' }),
          h('ellipse', { cx: 32, cy: 40, rx: 11, ry: 8, fill: '#fff4e4' }),
          ...eyes(25, 39, 30, 3),
          h('path', { d: 'M30 35h4l-2 2.5z', fill: '#4b3a2f' }),
          ...blush(37),
          smile(41, 4.2),
        ],
      },
      {
        id: 'panda', bg: '#e8f3ea',
        name: { en: 'Panda', zh: '熊猫' },
        render: () => [
          h('circle', { cx: 18, cy: 15, r: 7, fill: '#3d3a44' }),
          h('circle', { cx: 46, cy: 15, r: 7, fill: '#3d3a44' }),
          h('circle', { cx: 32, cy: 33, r: 17.5, fill: '#fdfbf7' }),
          h('ellipse', { cx: 24.5, cy: 30, rx: 5.6, ry: 6.6, fill: '#3d3a44', transform: 'rotate(-14 24.5 30)' }),
          h('ellipse', { cx: 39.5, cy: 30, rx: 5.6, ry: 6.6, fill: '#3d3a44', transform: 'rotate(14 39.5 30)' }),
          h('circle', { cx: 24.5, cy: 30, r: 1.9, fill: '#ffffff' }),
          h('circle', { cx: 39.5, cy: 30, r: 1.9, fill: '#ffffff' }),
          h('ellipse', { cx: 32, cy: 36.5, rx: 4.2, ry: 3, fill: '#3d3a44' }),
          ...blush(37),
          smile(41, 4.2),
        ],
      },
      {
        id: 'bunny', bg: '#ffe9f0',
        name: { en: 'Bunny', zh: '兔子' },
        render: () => [
          h('ellipse', { cx: 23, cy: 13, rx: 4.6, ry: 12, fill: '#fffaf6' }),
          h('ellipse', { cx: 23, cy: 14, rx: 2.4, ry: 8.5, fill: '#f5b9c8' }),
          h('ellipse', { cx: 41, cy: 13, rx: 4.6, ry: 12, fill: '#fffaf6' }),
          h('ellipse', { cx: 41, cy: 14, rx: 2.4, ry: 8.5, fill: '#f5b9c8' }),
          h('circle', { cx: 32, cy: 34, r: 16.5, fill: '#fffaf6' }),
          ...eyes(25.5, 38.5, 31, 3),
          h('path', { d: 'M30 36h4l-2 2.4z', fill: '#e88fa2' }),
          ...blush(37),
          smile(40, 4.2),
        ],
      },
      {
        id: 'bear', bg: '#f7ead9',
        name: { en: 'Bear', zh: '小熊' },
        render: () => [
          h('circle', { cx: 17, cy: 16, r: 7, fill: '#b3855f' }),
          h('circle', { cx: 47, cy: 16, r: 7, fill: '#b3855f' }),
          h('circle', { cx: 32, cy: 33, r: 17.5, fill: '#c99a74' }),
          muzzle('#f2ddc3'),
          ...eyes(25, 39, 30, 3),
          h('ellipse', { cx: 32, cy: 35, rx: 3.6, ry: 3, fill: '#4b3a2f' }),
          ...blush(38),
          smile(42, 4.2),
        ],
      },
      {
        id: 'frog', bg: '#e6f7e0',
        name: { en: 'Frog', zh: '青蛙' },
        render: () => [
          h('circle', { cx: 22, cy: 23, r: 7, fill: '#9fd8a4' }),
          h('circle', { cx: 42, cy: 23, r: 7, fill: '#9fd8a4' }),
          h('ellipse', { cx: 32, cy: 35, rx: 19, ry: 14.5, fill: '#9fd8a4' }),
          h('circle', { cx: 22, cy: 23, r: 5.2, fill: '#ffffff' }),
          h('circle', { cx: 42, cy: 23, r: 5.2, fill: '#ffffff' }),
          h('circle', { cx: 22.6, cy: 23.4, r: 2.2, fill: '#2f2b3a' }),
          h('circle', { cx: 41.4, cy: 23.4, r: 2.2, fill: '#2f2b3a' }),
          h('circle', { cx: 21.8, cy: 22.4, r: 0.7, fill: '#ffffff' }),
          h('circle', { cx: 40.6, cy: 22.4, r: 0.7, fill: '#ffffff' }),
          h('path', { d: 'M22 38q10 9 20 0', fill: 'none', stroke: '#3f6b45', strokeWidth: 1.6, strokeLinecap: 'round' }),
          ...blush(39),
        ],
      },
      {
        id: 'owl', bg: '#f1e6d6',
        name: { en: 'Owl', zh: '猫头鹰' },
        render: () => [
          h('path', { d: 'M16 14 L20 23 L12 22 Z', fill: '#b98a5f' }),
          h('path', { d: 'M48 14 L44 23 L52 22 Z', fill: '#b98a5f' }),
          h('circle', { cx: 32, cy: 34, r: 18, fill: '#c79c74' }),
          h('ellipse', { cx: 32, cy: 44, rx: 12, ry: 8, fill: '#efe0c9' }),
          h('circle', { cx: 24, cy: 28, r: 7.4, fill: '#fffaf0' }),
          h('circle', { cx: 40, cy: 28, r: 7.4, fill: '#fffaf0' }),
          h('circle', { cx: 24.5, cy: 28.2, r: 3.4, fill: '#4b3a2f' }),
          h('circle', { cx: 39.5, cy: 28.2, r: 3.4, fill: '#4b3a2f' }),
          h('circle', { cx: 23.5, cy: 27, r: 1.1, fill: '#ffffff' }),
          h('circle', { cx: 38.5, cy: 27, r: 1.1, fill: '#ffffff' }),
          h('path', { d: 'M32 32 L36.5 36.5 L32 40 L27.5 36.5 Z', fill: '#f0a35e' }),
        ],
      },
      {
        id: 'penguin', bg: '#dff0ff',
        name: { en: 'Penguin', zh: '企鹅' },
        render: () => [
          h('circle', { cx: 32, cy: 33, r: 18, fill: '#404a5f' }),
          h('ellipse', { cx: 32, cy: 35, rx: 13, ry: 12.5, fill: '#fffdf7' }),
          h('ellipse', { cx: 12.5, cy: 38, rx: 4.5, ry: 9, fill: '#404a5f' }),
          h('ellipse', { cx: 51.5, cy: 38, rx: 4.5, ry: 9, fill: '#404a5f' }),
          ...eyes(27, 37, 31, 2.9),
          h('path', { d: 'M32 34 L37 38.5 L32 42 L27 38.5 Z', fill: '#f0a35e' }),
          ...blush(38),
        ],
      },
      {
        id: 'koala', bg: '#e9eef5',
        name: { en: 'Koala', zh: '考拉' },
        render: () => [
          h('circle', { cx: 14, cy: 28, r: 9.5, fill: '#cfd8e1' }),
          h('circle', { cx: 50, cy: 28, r: 9.5, fill: '#cfd8e1' }),
          h('circle', { cx: 14, cy: 28, r: 5.5, fill: '#e6ebf1' }),
          h('circle', { cx: 50, cy: 28, r: 5.5, fill: '#e6ebf1' }),
          h('circle', { cx: 32, cy: 33, r: 16.5, fill: '#b8c2cf' }),
          ...eyes(25, 39, 29, 2.9),
          h('ellipse', { cx: 32, cy: 36.5, rx: 6, ry: 4.8, fill: '#6f7785' }),
          smile(44, 3.6),
        ],
      },
      {
        id: 'dog', bg: '#f8e9d8',
        name: { en: 'Dog', zh: '小狗' },
        render: () => [
          h('ellipse', { cx: 14, cy: 31, rx: 7, ry: 12, fill: '#c39a72', transform: 'rotate(-16 14 31)' }),
          h('ellipse', { cx: 50, cy: 31, rx: 7, ry: 12, fill: '#c39a72', transform: 'rotate(16 50 31)' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#e6c49b' }),
          h('ellipse', { cx: 32, cy: 39.5, rx: 10.5, ry: 8, fill: '#f7e7d4' }),
          ...eyes(25, 39, 30, 3),
          h('ellipse', { cx: 32, cy: 36.5, rx: 3.4, ry: 2.7, fill: '#4b3a2f' }),
          h('path', { d: 'M28 42q4 4 8 0', fill: 'none', stroke: '#3b3546', strokeWidth: 1.5, strokeLinecap: 'round' }),
          h('ellipse', { cx: 32, cy: 45.5, rx: 2.6, ry: 2.2, fill: '#ef8fa3' }),
          ...blush(38),
        ],
      },
      {
        id: 'hamster', bg: '#fff1d8',
        name: { en: 'Hamster', zh: '仓鼠' },
        render: () => [
          h('circle', { cx: 20, cy: 18, r: 5.5, fill: '#e6b878' }),
          h('circle', { cx: 44, cy: 18, r: 5.5, fill: '#e6b878' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#f2cd8a' }),
          h('ellipse', { cx: 32, cy: 39, rx: 10, ry: 7.5, fill: '#fff6e3' }),
          ...eyes(25, 39, 30, 2.9),
          h('path', { d: 'M30 36h4l-2 2.4z', fill: '#d98a95' }),
          ...blush(38),
          smile(42, 4),
        ],
      },
      {
        id: 'chick', bg: '#fff4c9',
        name: { en: 'Chick', zh: '小鸡' },
        render: () => [
          h('path', { d: 'M29 13 L30 7 M32 12 L32 6 M35 13 L34 7', stroke: '#e6b45a', strokeWidth: 1.8, strokeLinecap: 'round' }),
          h('circle', { cx: 32, cy: 34, r: 17, fill: '#ffd964' }),
          ...eyes(25, 39, 30, 3),
          h('path', { d: 'M29 36h6l-3 4z', fill: '#f0a35e' }),
          ...blush(37),
        ],
      },
      {
        id: 'pig', bg: '#ffe7ef',
        name: { en: 'Pig', zh: '小猪' },
        render: () => [
          h('path', { d: 'M17 22 L20 11 L31 18 Z', fill: '#eb9aae' }),
          h('path', { d: 'M47 22 L44 11 L33 18 Z', fill: '#eb9aae' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#f6b6c4' }),
          ...eyes(25, 39, 29, 2.9),
          h('ellipse', { cx: 32, cy: 38, rx: 8, ry: 6, fill: '#f8c9d4' }),
          h('ellipse', { cx: 29, cy: 38, rx: 1.2, ry: 1.8, fill: '#d97e95' }),
          h('ellipse', { cx: 35, cy: 38, rx: 1.2, ry: 1.8, fill: '#d97e95' }),
          ...blush(36),
        ],
      },
      {
        id: 'deer', bg: '#eaf4e6',
        name: { en: 'Deer', zh: '小鹿' },
        render: () => [
          h('path', { d: 'M26 16 L23 6 M26 16 L19 11 M38 16 L41 6 M38 16 L45 11', stroke: '#a97a52', strokeWidth: 2.2, strokeLinecap: 'round', fill: 'none' }),
          h('ellipse', { cx: 16, cy: 28, rx: 6, ry: 9, fill: '#c79a6c', transform: 'rotate(-24 16 28)' }),
          h('ellipse', { cx: 48, cy: 28, rx: 6, ry: 9, fill: '#c79a6c', transform: 'rotate(24 48 28)' }),
          h('circle', { cx: 32, cy: 33, r: 16.5, fill: '#d8a87c' }),
          h('ellipse', { cx: 32, cy: 40, rx: 10, ry: 7.5, fill: '#f8ecdd' }),
          ...eyes(25, 39, 30, 2.9),
          h('ellipse', { cx: 32, cy: 37, rx: 3.2, ry: 2.6, fill: '#4b3a2f' }),
          ...blush(38),
          smile(43, 4),
        ],
      },
      {
        id: 'raccoon', bg: '#eef0f4',
        name: { en: 'Raccoon', zh: '浣熊' },
        render: () => [
          h('path', { d: 'M17 22 L20 11 L31 18 Z', fill: '#8f96a3' }),
          h('path', { d: 'M47 22 L44 11 L33 18 Z', fill: '#8f96a3' }),
          h('circle', { cx: 32, cy: 33, r: 17, fill: '#b9bec9' }),
          h('path', { d: 'M14 29 Q18 24 24 27 Q28 29 32 28 Q36 29 40 27 Q46 24 50 29 Q48 36 40 37 Q36 34 32 35 Q28 34 24 37 Q16 36 14 29 Z', fill: '#5b6270' }),
          h('circle', { cx: 24.5, cy: 30.5, r: 2.2, fill: '#ffffff' }),
          h('circle', { cx: 39.5, cy: 30.5, r: 2.2, fill: '#ffffff' }),
          h('circle', { cx: 24.5, cy: 30.7, r: 1, fill: '#2f2b3a' }),
          h('circle', { cx: 39.5, cy: 30.7, r: 1, fill: '#2f2b3a' }),
          h('ellipse', { cx: 32, cy: 39, rx: 8, ry: 6, fill: '#eef0f3' }),
          h('ellipse', { cx: 32, cy: 36.5, rx: 2.8, ry: 2.3, fill: '#3d3a44' }),
          smile(43, 3.6),
        ],
      },
    ]

    const ANIMAL_BY_ID = Object.fromEntries(ANIMALS.map(animal => [animal.id, animal]))

    /** Tile colours the avatar picker offers: the portrait backgrounds, plus two neutrals. */
    const TILE_COLORS = [...new Set([...ANIMALS.map(animal => animal.bg), '#f3f4f6', '#ffe2e2'])]

    /** The animal list, localised for a picker. */
    function animalName(animal, lang) {
      return localized(animal.name, lang)
    }


    /** A link target that is safe to render: http(s), mailto or a relative path. */
    function safeHref(value) {
      const url = String(value || '').trim()
      return /^(https?:|mailto:|\/|\.\/)/i.test(url) ? url : '#'
    }

    /** Bold, inline code and links inside one prose block. */
    function inlineText(text) {
      const chunks = String(text ?? '').split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g)
      return chunks.map((chunk, index) => {
        if (/^\*\*[^*]+\*\*$/.test(chunk)) return h('strong', { key: index }, chunk.slice(2, -2))
        if (/^`[^`]+`$/.test(chunk)) return h('code', { key: index, className: 'bx-inline-code' }, chunk.slice(1, -1))
        const link = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(chunk)
        if (link) return h('a', { key: index, href: safeHref(link[2]), target: '_blank', rel: 'noreferrer' }, link[1])
        return chunk
      })
    }

    /** Split fenced code from prose, then decorate the prose. */
    function RichText({ text }) {
      const parts = String(text ?? '').split('```')
      return h(React.Fragment, null, parts.map((part, index) => {
        if (index % 2 === 1) return h('pre', { key: index, className: 'bx-code' }, part.replace(/^[\w-]*\n/, ''))
        return h('div', { key: index, className: 'bx-text' }, inlineText(part))
      }))
    }

    /** The activity of the current turn, ticking once a second while it runs. */
    function LiveBar({ turn, t }) {
      const [, setTick] = useState(0)
      useEffect(() => {
        const timer = setInterval(() => setTick(value => value + 1), 1000)
        return () => clearInterval(timer)
      }, [])
      if (!turn) return null
      const seconds = Math.max(0, Math.round((Date.now() - (turn.since || Date.now())) / 1000))
      const label = turn.activity || t('working')
      return h('div', { className: 'bx-livebar', role: 'status' },
        h('span', { className: 'bx-live-dot' }),
        h('span', null, label),
        h('span', { className: 'bx-mono' }, '· ' + seconds + 's'),
      )
    }

    /** One message, optionally a reply shown under its root. */
    function MessageRow({ message, botsById, bot, byId, t, lang, live, onReply, onOpenThread, replyCount, busy }) {
      const sender = botsById[message.senderBotId] || bot
      const quoted = message.replyTo ? byId[message.replyTo] : null
      if (message.from === 'system' || message.kind === 'system') {
        return h('div', { className: 'bx-system' }, message.text)
      }
      if (message.kind === 'handoff') {
        return h('div', { className: 'bx-whisper', title: message.text }, h(Icon, { name: 'users', size: 12 }), h('span', { className: 'bx-bot-sub' }, excerpt(message.text, 150)))
      }
      const mine = message.from === 'user'
      const failed = message.status === 'failed'
      return h('div', { className: cx('bx-msg', mine && 'is-user') },
        mine ? null : h(Avatar, { bot: sender, size: 26, busy: Boolean(live) }),
        h('div', { className: 'bx-msg-main' },
          h('div', { className: 'bx-msg-meta' },
            h('span', { className: 'bx-msg-name' }, mine ? t('you') : (sender?.name || '?')),
            message.kind === 'report' ? h(Chip, { tone: 'bx-chip-brand' }, t('reportChip')) : null,
            message.status === 'queued' ? h(Chip, null, t('queuedMsg')) : null,
            failed ? h(Chip, { tone: 'bx-chip-err' }, t('failedMsg')) : null,
            h('span', null, clockTime(message.at, lang)),
            replyCount > 0 ? h('button', { type: 'button', className: 'bx-threadlink', onClick: () => onOpenThread(message.id) }, t('replies', { n: replyCount })) : null,
            h('span', { className: 'bx-msg-tools' },
              h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-sm', onClick: () => onReply(message), title: t('reply'), 'aria-label': t('reply') }, h(Icon, { name: 'reply', size: 12 })),
            ),
          ),
          h('div', { className: cx('bx-bubble', message.kind === 'report' && 'is-report', failed && 'is-failed') },
            quoted ? h('div', { className: 'bx-quote' },
              h('span', { className: 'bx-quote-who' }, quoted.from === 'user' ? t('you') : (botsById[quoted.senderBotId]?.name || bot?.name || '?')),
              h('span', null, excerpt(quoted.text, 160)),
            ) : null,
            h(RichText, { text: message.text }),
            failed && message.error ? h('div', { className: 'bx-error' }, message.error) : null,
          ),
        ),
      )
    }

    /** The chat column: roots with their quoted replies, the live bar and the composer. */
    function ChatPane({ bot, botsById, messages, t, lang, live, tasks, busy, onSend, onReply, onOpenThread, threadId }) {
      const [draft, setDraft] = useState('')
      const [replyTo, setReplyTo] = useState(null)
      const scrollRef = useRef(null)
      const bottomRef = useRef(true)
      const areaRef = useRef(null)
      const byId = useMemo(() => {
        const map = {}
        for (const message of messages) map[message.id] = message
        return map
      }, [messages])
      const { roots, replies } = useMemo(() => {
        const rootList = []
        const byThread = new Map()
        for (const message of messages) {
          if (message.threadId) {
            const list = byThread.get(message.threadId) ?? []
            list.push(message)
            byThread.set(message.threadId, list)
          } else {
            rootList.push(message)
          }
        }
        return { roots: rootList, replies: byThread }
      }, [messages])
      const turn = useMemo(() => {
        // A hand-off runs in another session: show that bot working here, where
        // the request was made, not only on its own Tasks tab.
        const active = (tasks || []).find(task => task.requester?.botId === bot?.id && (task.status === 'working' || task.status === 'queued'))
        const entries = Object.values(live || {})
        if (active) {
          const running = entries.find(entry => entry.taskId === active.id && entry.status === 'working')
          const who = botsById[active.botId]?.name || '?'
          if (running) return { ...running, activity: who + ' · ' + (running.activity || t('working')) }
          if (active.status === 'queued') return { botId: bot?.id, status: 'working', activity: who + ' · ' + t('taskStatusQueued'), since: active.createdAt }
        }
        return entries.find(entry => entry.botId === bot?.id && entry.status === 'working')
      }, [live, tasks, botsById, bot?.id, t])

      const scrollToEnd = useCallback(() => {
        const element = scrollRef.current
        if (element) element.scrollTop = element.scrollHeight
      }, [])

      useEffect(() => { if (bottomRef.current) scrollToEnd() }, [messages.length, scrollToEnd])
      useEffect(() => { setReplyTo(null); setDraft('') }, [bot?.id])
      useEffect(() => { if (replyTo && !byId[replyTo.id]) setReplyTo(null) }, [byId, replyTo])

      const grow = () => {
        const element = areaRef.current
        if (!element) return
        element.style.height = 'auto'
        element.style.height = Math.min(180, element.scrollHeight) + 'px'
      }

      const submit = () => {
        const body = draft.trim()
        if (body === '' || busy) return
        onSend(body, { replyTo: replyTo?.id ?? null, threadId: replyTo ? (replyTo.threadId || replyTo.id) : null })
        setDraft('')
        setReplyTo(null)
        if (areaRef.current) areaRef.current.style.height = 'auto'
        bottomRef.current = true
      }

      if (!bot) {
        return h(Empty, { icon: 'bot', title: t('noBots'), hint: t('noBotsHint') })
      }

      return h(React.Fragment, null,
        h('div', {
          className: 'bx-chat',
          ref: scrollRef,
          onScroll: event => {
            const element = event.currentTarget
            bottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 90
          },
        },
          h('div', { className: 'bx-chat-inner' },
            roots.length === 0
              ? h(Empty, { icon: 'chat', title: t('noMessages'), hint: t('noMessagesHint') })
              : roots.map(root => {
                  const thread = replies.get(root.id) ?? []
                  return h(React.Fragment, { key: root.id },
                    h(MessageRow, { message: root, botsById, bot, byId, t, lang, live: false, onReply: setReplyTo, onOpenThread, replyCount: thread.length, busy }),
                    thread.length > 0 ? h('div', { className: 'bx-replies' }, thread.map(reply => h(MessageRow, {
                      key: reply.id, message: reply, botsById, bot, byId, t, lang, live: turn, onReply: setReplyTo, onOpenThread, replyCount: 0, busy,
                    }))) : null,
                  )
                }),
          ),
        ),
        h(LiveBar, { turn, t }),
        h('div', { className: 'bx-composer' },
          h('div', { className: 'bx-composer-inner' },
            h('div', { className: 'bx-composer-box' },
              replyTo ? h('div', { className: 'bx-composer-quote' },
                h(Icon, { name: 'reply', size: 12 }),
                h('span', { className: 'bx-composer-quote-text' }, t('replyingTo') + ': ' + excerpt(replyTo.text, 120)),
                h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-sm', onClick: () => setReplyTo(null), 'aria-label': t('cancelReply') }, h(Icon, { name: 'close', size: 12 })),
              ) : null,
              h('textarea', {
                className: 'bx-textarea',
                ref: areaRef,
                rows: 1,
                value: draft,
                placeholder: t('composerPlaceholder', { name: bot.name }),
                onChange: event => { setDraft(event.target.value); grow() },
                onKeyDown: event => {
                  if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit() }
                  if (event.key === 'Escape') setReplyTo(null)
                },
              }),
              h('div', { className: 'bx-composer-foot' },
                h('span', { className: 'bx-composer-hint' }, bot.dispatcher ? t('dispatcherHint') : (bot.role || t('optional'))),
                h('button', { type: 'button', className: 'bx-btn bx-btn-primary', disabled: busy || draft.trim() === '', onClick: submit },
                  busy ? h(Spinner) : h(Icon, { name: 'send', size: 14 }),
                  h('span', null, t('send')),
                ),
              ),
            ),
          ),
        ),
      )
    }

    /** A thread on its own, beside the chat. */
    function ThreadDrawer({ bot, botsById, messages, rootId, t, lang, live, busy, onClose, onSend, onReply }) {
      const [draft, setDraft] = useState('')
      const [replyTo, setReplyTo] = useState(null)
      const byId = useMemo(() => { const map = {}; for (const message of messages) map[message.id] = message; return map }, [messages])
      const root = byId[rootId]
      const thread = useMemo(() => messages.filter(message => message.threadId === rootId), [messages, rootId])
      if (!root) return null
      const submit = () => {
        const body = draft.trim()
        if (body === '' || busy) return
        onSend(body, { replyTo: replyTo?.id ?? rootId, threadId: rootId })
        setDraft('')
        setReplyTo(null)
      }
      return h('aside', { className: 'bx-drawer', role: 'dialog', 'aria-label': t('thread') },
        h('div', { className: 'bx-drawer-head' },
          h(Icon, { name: 'chat', size: 15 }),
          h('strong', { style: { flex: '1 1 auto', fontSize: '13px' } }, t('thread')),
          h('button', { type: 'button', className: 'bx-btn bx-btn-ghost bx-btn-icon', onClick: onClose, 'aria-label': t('closeThread') }, h(Icon, { name: 'close', size: 15 })),
        ),
        h('div', { className: 'bx-drawer-body' },
          h('div', { className: 'bx-card' }, h(MessageRow, { message: root, botsById, bot, byId, t, lang, live: false, onReply: setReplyTo, onOpenThread: () => {}, replyCount: thread.length })),
          h('div', { className: 'bx-list', style: { marginTop: '10px' } }, thread.map(reply => h(MessageRow, { key: reply.id, message: reply, botsById, bot, byId, t, lang, live, onReply: setReplyTo, onOpenThread: () => {}, replyCount: 0, busy }))),
          thread.length === 0 ? h('p', { className: 'bx-muted' }, t('noMessages')) : null,
        ),
        h('div', { className: 'bx-composer' },
          h('div', { className: 'bx-composer-inner' }, h('div', { className: 'bx-composer-box' },
            replyTo ? h('div', { className: 'bx-composer-quote' }, t('replyingTo') + ': ' + excerpt(replyTo.text, 90)) : null,
            h('textarea', { className: 'bx-textarea', rows: 2, value: draft, placeholder: t('composerPlaceholder', { name: bot?.name || '' }), onChange: event => setDraft(event.target.value), onKeyDown: event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); submit() } } }),
            h('div', { className: 'bx-composer-foot' },
              h('span', { className: 'bx-composer-hint' }),
              h('button', { type: 'button', className: 'bx-btn bx-btn-primary', disabled: busy || draft.trim() === '', onClick: submit }, h(Icon, { name: 'send', size: 14 }), t('send')),
            ),
          )),
        ),
      )
    }

    /** The fields shared by the profile and the new-bot dialog. */
    function BotFields({ draft, setDraft, t, lang, teams, abilities, catalog, folder }) {
      const set = (key, value) => setDraft(current => ({ ...current, [key]: value }))
      const abilityLabel = ability => (ability.name && typeof ability.name === 'object' ? (ability.name[lang] || ability.name.en) : ability.name)
      const options = modelOptions(catalog)
      return h('div', { className: 'bx-form' },
        h('div', { className: 'bx-form-row' },
          h(Field, { label: t('name'), hint: t('nameHint') }, h('input', { className: 'bx-input', value: draft.name, onChange: event => set('name', event.target.value) })),
          h(Field, { label: t('handle'), hint: t('handleHint') }, h('input', { className: 'bx-input', value: draft.handle, onChange: event => set('handle', event.target.value.toLowerCase()) })),
        ),
        h('div', { className: 'bx-form-row' },
          h(Field, { label: t('role'), hint: t('roleHint') }, h('input', { className: 'bx-input', value: draft.role, onChange: event => set('role', event.target.value) })),
          h(Field, { label: t('team') }, h('select', { className: 'bx-select', value: draft.teamId || '', onChange: event => set('teamId', event.target.value) },
            h('option', { value: '' }, t('noTeam')),
            teams.map(team => h('option', { key: team.id, value: team.id }, team.name)),
          )),
        ),
        h(Field, { label: t('model') }, h('select', { className: 'bx-select', value: modelValue(draft.model), onChange: event => set('model', parseModel(event.target.value)) },
          h('option', { value: '' }, t('defaultModel')),
          options.map(option => h('option', { key: option.value, value: option.value }, option.label)),
        )),
        h(Field, { label: t('persona'), hint: t('personaHint') }, h('textarea', { className: 'bx-textarea bx-input bx-textarea-field', value: draft.persona, onChange: event => set('persona', event.target.value) })),
        h(Field, { label: t('skills'), hint: t('skillsHint') }, h('input', { className: 'bx-input', value: (draft.skills || []).map(skill => skill.name).join(', '), onChange: event => set('skills', event.target.value.split(',').map(name => name.trim()).filter(Boolean).map(name => ({ name, description: '', enabled: true }))) })),
        h(Field, { label: t('abilities') }, h('div', { className: 'bx-grid3' }, abilities.map(ability => h('label', { key: ability.id, className: 'bx-check' },
          h('input', { type: 'checkbox', checked: draft.abilities?.[ability.id] !== false, onChange: event => set('abilities', { ...(draft.abilities || {}), [ability.id]: event.target.checked }) }),
          h('span', null, abilityLabel(ability)),
        )))),
        h(Field, { label: t('folder'), hint: t('folderHint') }, h('input', { className: 'bx-input bx-mono', value: draft.folder || '', placeholder: folder || '', onChange: event => set('folder', event.target.value) })),
        h(Field, { label: t('avatar'), hint: t('avatarHint') },
          h('div', { className: 'bx-animal-grid' }, ANIMALS.map(animal => h('button', {
            key: animal.id, type: 'button', className: 'bx-animal-tile',
            'aria-pressed': draft.avatar?.kind === 'animal' && draft.avatar.animal === animal.id,
            title: animalName(animal, lang),
            onClick: () => set('avatar', { kind: 'animal', animal: animal.id, color: animal.bg }),
          },
            h(Avatar, { bot: { name: draft.name || animal.id, avatar: { kind: 'animal', animal: animal.id, color: animal.bg } }, size: 38 }),
            h('span', { className: 'bx-animal-name' }, animalName(animal, lang)),
          ))),
        ),
        h(Field, { label: t('colour'), hint: t('avatarColourHint') },
          h('div', { className: 'bx-swatches' }, TILE_COLORS.map(color => h('button', {
            key: color, type: 'button', className: 'bx-swatch', style: { background: color }, 'aria-pressed': draft.avatar?.color === color, 'aria-label': color,
            onClick: () => set('avatar', { ...(draft.avatar || { kind: 'animal', animal: 'cat' }), color }),
          }))),
        ),
        h('div', { className: 'bx-rowgap' },
          draft.teamId ? h('label', { className: 'bx-check' }, h('input', { type: 'checkbox', checked: draft.lead === true, onChange: event => set('lead', event.target.checked) }), h('span', null, t('leadToggle'))) : null,
          h('label', { className: 'bx-check' }, h('input', { type: 'checkbox', checked: draft.dispatcher === true, onChange: event => set('dispatcher', event.target.checked) }), h('span', null, t('dispatcherToggle'))),
        ),
        draft.teamId && draft.lead ? h('p', { className: 'bx-hint' }, t('leadHint')) : null,
        draft.dispatcher ? h('p', { className: 'bx-hint' }, t('dispatcherHint')) : null,
      )
    }

    /** Turn a stored bot into an editable draft. */
    function draftOf(bot, folder) {
      return {
        name: bot?.name || '',
        handle: bot?.handle || '',
        role: bot?.role || '',
        teamId: bot?.teamId || '',
        persona: bot?.persona || '',
        skills: bot?.skills || [],
        abilities: bot?.abilities || {},
        model: bot?.model || null,
        folder: bot?.folder || folder || '',
        avatar: bot?.avatar || { kind: 'animal', animal: 'cat', color: ANIMAL_BY_ID.cat.bg },
        dispatcher: bot?.dispatcher === true,
        lead: bot?.lead === true,
      }
    }

    /** The Profile tab of one bot. */
    function ProfilePane({ bot, t, lang, teams, abilities, catalog, folder, busy, onSave, onDelete, onNewTopic, onOpenSession }) {
      const [draft, setDraft] = useState(() => draftOf(bot, folder))
      const [saved, setSaved] = useState(false)
      const [failure, setFailure] = useState('')
      useEffect(() => { setDraft(draftOf(bot, folder)); setFailure('') }, [bot?.id, bot?.updatedAt, folder])
      useEffect(() => { setSaved(false) }, [bot?.id])
      if (!bot) return h(Empty, { icon: 'bot', title: t('noBots'), hint: t('noBotsHint') })
      const save = async () => {
        setFailure('')
        try {
          await onSave(bot.id, draft)
          setSaved(true)
          setTimeout(() => setSaved(false), 1800)
        } catch (error) {
          setFailure(String(error?.message || error))
        }
      }
      return h('div', { className: 'bx-page' }, h('div', { className: 'bx-page-inner' },
        h('div', { className: 'bx-page-head' },
          h('div', null,
            h('h2', { className: 'bx-page-title' }, t('profile')),
            h('p', { className: 'bx-page-sub' }, t('createdAt') + ' ' + dateTime(bot.createdAt, lang)),
          ),
          h('div', { className: 'bx-page-head-actions' },
            h(Btn, { kind: 'ghost', icon: 'spark', onClick: onNewTopic, title: t('newTopicHint') }, t('newTopic')),
            h(Btn, { kind: 'ghost', icon: 'external', onClick: () => onOpenSession(bot.sessionId), disabled: !bot.sessionId, title: bot.sessionId ? t('openInHarness') : t('openInHarnessHint') }, t('openInHarness')),
            h(Btn, { kind: 'primary', onClick: save, disabled: busy }, busy ? t('saving') : t('save')),
          ),
        ),
        saved ? h('p', { className: 'bx-muted' }, t('saved')) : null,
        failure ? h('p', { className: 'bx-error', role: 'alert' }, failure) : null,
        h('div', { className: 'bx-card' }, h(BotFields, { draft, setDraft, t, lang, teams, abilities, catalog, folder })),
        h('div', { className: 'bx-card' },
          h('div', { className: 'bx-card-head' }, h('h3', { className: 'bx-card-title' }, t('deleteBot'))),
          h('p', { className: 'bx-muted' }, t('deleteBotHint')),
          h('div', null, h(Btn, { kind: 'danger', icon: 'trash', onClick: () => onDelete(bot) }, t('delete'))),
        ),
      ))
    }