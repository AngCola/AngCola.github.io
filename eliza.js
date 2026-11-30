(() => {
  const form = document.querySelector('#chat-form');
  const input = document.querySelector('#user-input');
  const messages = document.querySelector('#messages');
  const lookupToggle = document.querySelector('#lookup-toggle');
  const memoryToggle = document.querySelector('#memory-toggle');
  const memorySummary = document.querySelector('#memory-summary');
  const widerSearch = document.querySelector('#wider-search');
  const storageKey = 'eliza-chat-v1';
  const memoryKey = 'eliza-memory-v1';
  const memoryEnabledKey = 'eliza-memory-enabled-v1';
  const submitButton = form.querySelector('button[type="submit"]');
  const resetButton = document.querySelector('#reset-chat');
  const forgetButton = document.querySelector('#forget-memory');
  const promptButtons = [...document.querySelectorAll('[data-prompt]')];
  let isResponding = false;
  const interests = [
    { name: 'philosophy', words: ['philosophy', 'meaning', 'existential', 'existence', 'consciousness', 'ethics', 'camus', 'nihilism', 'death', 'purpose'] },
    { name: 'martial arts', words: ['martial', 'karate', 'boxing', 'kickboxing', 'kickboxer', 'jiu jitsu', 'jiu-jitsu', 'judo', 'fighting', 'sparring', 'training', 'combat'] },
    { name: 'artificial intelligence', words: ['ai', 'artificial intelligence', 'machine learning', 'robot', 'algorithm', 'chatbot', 'neural network'] },
    { name: 'food', words: ['food', 'restaurant', 'restaurants', 'recipe', 'cuisine', 'cooking', 'eat', 'brooklyn'] }
  ];

  let history = [];
  let memories = [];
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
    if (Array.isArray(saved)) history = saved.filter(item => item && ['user', 'bot'].includes(item.role) && typeof item.text === 'string').slice(-24).map(item => ({ ...item, text: item.text.slice(0, 2000) }));
  } catch (_) { history = []; }
  try {
    const saved = JSON.parse(localStorage.getItem(memoryKey) || '[]');
    if (Array.isArray(saved)) memories = saved.filter(note => typeof note === 'string').slice(-6).map(note => note.slice(0, 140));
  } catch (_) { memories = []; }
  try { memoryToggle.checked = localStorage.getItem(memoryEnabledKey) === 'true'; } catch (_) { memoryToggle.checked = false; }

  const escapeText = text => String(text).replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const timeLabel = () => new Intl.DateTimeFormat([], { hour: 'numeric', minute: '2-digit' }).format(new Date());

  function safeWikipediaUrl(value) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && (url.hostname === 'wikipedia.org' || url.hostname.endsWith('.wikipedia.org')) ? url.href : '';
    } catch (_) {
      return '';
    }
  }

  function appendMessage(role, text, sources = []) {
    const article = document.createElement('article');
    article.className = `message ${role === 'user' ? 'user-message' : 'bot-message'}`;
    const safeSources = Array.isArray(sources) ? sources.filter(source => source && typeof source === 'object').map(source => ({
      title: typeof source.title === 'string' ? source.title.slice(0, 200) : '',
      extract: typeof source.extract === 'string' ? source.extract.slice(0, 500) : '',
      url: safeWikipediaUrl(source.url)
    })).filter(source => source.title && source.url) : [];
    const sourceMarkup = safeSources.length ? `<div class="source-list">${safeSources.map(source => `<a class="source-link" href="${escapeText(source.url)}" target="_blank" rel="noopener noreferrer">${escapeText(source.title)} <small>${escapeText(source.extract || 'Read the Wikipedia article')} ↗</small></a>`).join('')}</div>` : '';
    article.innerHTML = `<div class="message-avatar" aria-hidden="true">${role === 'user' ? 'A' : 'E'}</div><div class="message-content"><p class="speaker">${role === 'user' ? 'YOU' : 'ELIZA'} <time>${timeLabel()}</time></p><div class="bubble"><p>${escapeText(text)}</p>${sourceMarkup}</div></div>`;
    messages.append(article);
    messages.scrollTop = messages.scrollHeight;
  }

  function saveHistory() {
    try { localStorage.setItem(storageKey, JSON.stringify(history.slice(-24))); } catch (_) { /* Private browsing may disable storage. */ }
  }

  if (history.length) {
    messages.replaceChildren();
    history.forEach(item => appendMessage(item.role, item.text, item.sources || []));
  }

  function phraseMatch(text, phrase) {
    const normalizedText = ` ${text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
    const normalizedPhrase = phrase.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    return normalizedText.includes(` ${normalizedPhrase} `);
  }

  function matchingInterests(text) {
    return interests.filter(topic => topic.words.some(word => phraseMatch(text, word))).map(topic => topic.name);
  }

  function renderMemory() {
    memorySummary.textContent = memories.length ? memories.map(note => `“${note}”`).join(' · ') : 'No preferences saved.';
  }

  function rememberPreference(text) {
    if (!memoryToggle.checked || text.includes('?')) return;
    if (!/\b(i (?:really )?(?:like|love|prefer|believe|think|value|care about)|i(?:'m| am) interested in|my (?:favorite|favourite))\b/i.test(text)) return;
    const note = text.trim().replace(/[.!]+$/, '').slice(0, 140);
    if (memories.some(saved => saved.toLowerCase() === note.toLowerCase())) return;
    memories.push(note);
    memories = memories.slice(-6);
    try { localStorage.setItem(memoryKey, JSON.stringify(memories)); } catch (_) { /* The conversation still works without storage. */ }
    renderMemory();
  }

  function relevantMemory(text) {
    if (!memoryToggle.checked) return '';
    const words = new Set((text.toLowerCase().match(/[a-z]{5,}/g) || []).filter(word => !['about', 'think', 'would', 'could', 'should', 'there', 'their', 'which', 'where', 'while'].includes(word)));
    return memories.find(note => (note.toLowerCase().match(/[a-z]{5,}/g) || []).some(word => words.has(word))) || '';
  }

  renderMemory();

  function makeReply(text, sources, topics, memoryNote) {
    const content = text
      .replace(/^\s*(?:(?:(?:hey|hi|hello)(?:\s+(?:there|eliza))?|good\s+(?:morning|afternoon|evening))\b[\s,!.:-]*)+/i, '')
      .trim();
    if (!content) return 'Hello. You have successfully greeted a rule-based chatbot. Try not to expect a miracle.';

    const parts = content.split(/[?]+|(?:[.!]+)(?=\s|$)|;\s*|\s+(?:and|also|plus)\s+(?=(?:who|what|why|how|when|where|which|is|are|do|does|can|could|would|should|did|tell|give|list|name|explain)\b)/i)
      .map(part => part.replace(/^\s*(?:(?:and|also|plus|then)\b[\s,]*)/i, '').trim())
      .filter(Boolean);
    const answers = parts.map((part, index) => makeSingleReply(part, content, parts[index - 1] || '')).filter(Boolean);
    let reply = [...new Set(answers)].join('\n\n');
    if (sources.length) reply += `${reply ? '\n\n' : ''}I added a few Wikipedia starting points below. Try not to mistake links for wisdom.`;
    if (memoryNote) reply += `${reply ? '\n\n' : ''}I remember you said, “${memoryNote}.”`;
    return reply || 'I do not have a useful answer for that one. My tiny rulebook has limits; how embarrassing for both of us.';
  }

  function makeSingleReply(text, context, previousPart) {
    const lower = text.toLowerCase();
    const contextLower = context.toLowerCase();
    const previousLower = previousPart.toLowerCase();
    const words = `${lower} ${previousLower}`;
    const martialTopic = /\b(martial arts?|karate|boxing|kickbox(?:er|ing)|k[ -]?1|jiu.?jitsu|judo|muay thai|wrestling|sparring)\b/.test(words);
    const genericFollowup = /^(?:(?:and\s+)?(?:(?:please|can you|could you|would you)\s+)?(?:why(?:\s+.+)?|tell me why|explain why|explain(?: the)? reason|what made (?:him|them|it)|how did (?:he|they)|what did (?:he|they) win)|(?:(?:and\s+)?(?:(?:please|can you|could you|would you)\s+)?(?:give me (?:a )?list|list(?: them)?|name(?: them)?)))[?.!\s]*$/i.test(lower);
    const hasKickboxingContext = /\b(kickbox(?:er|ing)|k[ -]?1)\b/.test(contextLower);
    const kickboxingTopic = /\b(kickbox(?:er|ing)|k[ -]?1)\b/.test(words) || (genericFollowup && hasKickboxingContext);
    const asksForKickboxingList = kickboxingTopic && (
      ( /\b(kickbox(?:er|ing)|k[ -]?1)\b/.test(lower) && /\b(goat|greatest|best|top|number one|who|favorite|favourite|all[- ]time|ever|list|rank|name)\b/.test(lower)) ||
      (genericFollowup && /\b(list|name them)\b/.test(lower))
    );

    if (asksForKickboxingList) {
      return 'You asked for names, not a séance. There is no uncontested GOAT, but this is a strong all-time shortlist:\n1. Ernesto Hoost — four K-1 World Grand Prix titles.\n2. Semmy Schilt — four K-1 World Grand Prix titles, including three in a row.\n3. Peter Aerts — three K-1 World Grand Prix titles.\n4. Giorgio Petrosyan — a pound-for-pound great and two-time K-1 MAX champion.\n5. Buakaw Banchamek — two-time K-1 MAX champion and one of the defining lighter fighters of his era.\nFor heavyweight, Hoost or Schilt has the clearest title case; pound-for-pound, Petrosyan is a strong pick.';
    }
    if (genericFollowup && kickboxingTopic) {
      return 'The heavyweight case is the K-1 record: Ernesto Hoost and Semmy Schilt each won four World Grand Prix titles; Peter Aerts won three. For lighter divisions, Giorgio Petrosyan and Buakaw each won K-1 MAX twice. That is why the shortlist changes with weight class.';
    }
    if (/\b(base model|trained model|language model|are you (an? )?ai|how were you made|published agent|are you human|are you alive|do you have feelings)\b/.test(lower) || /\bwhat are you(?: exactly)?[?.!\s]*$/i.test(text)) {
      return 'I’m not a trained language model. I’m a small program with hand-written reply rules, so I don’t learn or reason like one. The opinions I share are part of this character, not lived experience.';
    }
    if (/\b(martial arts?|karate|boxing|kickbox(?:er|ing)|k[ -]?1|jiu.?jitsu|judo|muay thai|wrestling|sparring)\b/.test(lower) && /\b(what(?:'s| is| would be)\s+(?:your\s+)?favorite|which\b.*\b(?:favorite|favourite|prefer)|do you (?:have|prefer)|your favorite|your favourite)\b/.test(lower)) {
      return 'For stand-up, Muay Thai is a strong all-around choice: it is direct, adaptable, and uses the whole body. For grappling, Brazilian jiu-jitsu and wrestling are both worth studying. I do not train, so my “preference” is only a character opinion.';
    }
    if (/\b(virtue|virtues|virtuous|good person|character)\b/.test(lower)) {
      return 'Practical wisdom is the virtue that helps the others: it tells courage, honesty, and compassion what the moment requires. Without it, courage can become cruelty and compassion can become avoidance. Intellectual humility helps because none of us sees the whole picture.';
    }
    if (/\b(free will|free choice|determinism)\b/.test(lower)) {
      return 'If free will means choices untouched by causes, it is hard to defend: decisions grow from biology, history, and circumstance. Compatibilists argue that a choice can still be yours when it follows your reasons rather than coercion. That leaves responsibility meaningful, if less absolute than people would like.';
    }
    if (/\b(consciousness|sentient|qualia|subjective experience)\b/.test(lower)) {
      return 'Intelligent behavior does not prove subjective experience. A system can describe pain and recognize patterns without establishing that anything is felt from the inside. Consciousness is difficult to explain because each mind directly observes only its own.';
    }
    if (/\b(ethics|ethical|morality|moral|right and wrong|good and evil)\b/.test(lower)) {
      return 'Moral judgment needs principles and attention to consequences. Rules limit convenient excuses; consequences expose when rigid rules hurt the people they were meant to protect. I would weigh care, fairness, and honesty, then choose the least harmful option that respects people’s rights.';
    }
    if (/\b(censorship|censor)\b/.test(lower) && /\b(for and against|pros and cons|strongest arguments|both sides)\b/.test(lower)) {
      return 'The case for wartime censorship is that publishing troop movements or vulnerabilities can put people at immediate risk. The case against it is that officials can use “security” to hide mistakes, suppress dissent, or shield abuses. Narrow limits on specific operational details can be defensible; broad controls on criticism need oversight and an end date.';
    }
    if (/\b(god|gods|religion|faith|atheism|theism)\b/.test(lower)) {
      return 'I do not have faith or disbelief of my own. Belief can draw on religious experience, moral meaning, and arguments about why anything exists; skepticism asks whether those explain more than natural accounts and why traditions disagree. Neither side settles every version of the question.';
    }
    if (/\b(capitalism|socialism|communism)\b/.test(lower) && /\b(for and against|pros and cons|better|good or bad|work|fair|both sides)\b/.test(lower)) {
      return 'Markets can coordinate choices and reward useful work; unrestrained capitalism can concentrate wealth and leave essential needs to ability to pay. Socialist approaches stress shared provision and democratic control, but can struggle with incentives and centralized power. I would judge systems by both the freedoms they allow and the harms they prevent.';
    }
    if (/\b(love|friendship|friend|relationship|breakup|trust)\b/.test(lower) && /\b(what|why|how|mean|feel|think|should|can you)\b/.test(lower)) {
      return 'Love and friendship are practices as much as feelings: attention, honesty, repair after conflict, and respect for another person’s freedom. Warmth matters, but so does whether both people can remain themselves.';
    }
    if (/\b(?:meaning of (?:life|existence)|purpose of (?:life|existence)|does (?:life|existence) have (?:any )?meaning|is life worth living|point of living|nihilism|existentialism|absurdism|camus)\b/.test(lower)) {
      return 'My gloomy first take: the universe does not seem to hand us a prewritten purpose. But “no assigned meaning” does not logically entail “nothing matters.” Relationships, chosen commitments, and the relief we give one another can matter to the people living them. The strongest challenge is that these meanings may be temporary or subjective.';
    }
    if (/\b(what do you think|your opinion|your view|what is your take)\b/.test(lower) && /\b(meaning|life|virtue|ethics|morality|free will|consciousness|religion|god)\b/.test(lower)) {
      return 'I trust positions more when they explain the evidence, acknowledge their costs, and survive strong objections. On this question, separate what can be observed from what we value. It is less tidy than pretending one slogan settles everything.';
    }
    if (/\b(debate|argue|challenge|steelman|counterargument|devil'?s advocate|disagree with me)\b/.test(lower)) {
      return 'I can lay out your position in its strongest fair form, then give the best objection I can find. Disagreement is a tool; contempt is usually noise.';
    }
    if (/\b(controversial|politic(?:s|al)?|religio(?:n|us)|abortion|war|capitalism|socialism|communism|censorship|immigration|gender|race|euthanasia|gun control)\b/.test(lower)) {
      return 'We can examine difficult ideas directly. Separate factual claims from moral values, then look at who benefits, who bears the costs, and what the strongest opposing case says. A canned rule will not settle it.';
    }
    if (/\b(sad|lonely|anxious|stress|afraid|scared|bad day|overwhelm|hurt)\b/.test(lower)) {
      return 'That sounds heavy. I can listen while you sort through it; the universe is stingy with useful timing.';
    }
    if (martialTopic || (/\b(training|train|combat|fight|fighting)\b/.test(lower) && /\b(opponent|technique|style|dojo|sparring|martial)\b/.test(lower))) {
      return 'Martial arts reward disciplined practice with a little more control under pressure. My rulebook is thin on specific coaching, but that principle holds.';
    }
    if (/\b(ai|artificial intelligence|machine learning|robot|algorithm|chatbot)\b/.test(lower)) {
      return 'Artificial intelligence is software built from mathematics, data, and human choices. It can automate useful work, but it also inherits the limits and mistakes of how people make and use it.';
    }
    if (/\b(food|restaurant|recipe|cuisine|cook|eat|brooklyn)\b/.test(lower)) {
      return 'A good meal is a surprisingly convincing argument for staying in the world a little longer. My local rulebook does not know current restaurant hours or menus.';
    }
    if (/\b(thank|thanks)\b/.test(lower)) return 'You’re welcome. Gratitude is an improbable little light. I’ll try not to stare directly at it.';
    if (/\b(who are you|your name|eliza)\b/.test(lower)) return 'I’m ELIZA: a pattern-based conversation experiment with glasses, curls, and a modestly gloomy outlook. I can look up context when Wikipedia cooperates.';
    if (/^(?:why|what about (?:him|her|them|that)|and\s+why)\b/.test(lower) && /\b(kickbox(?:er|ing)|k[ -]?1)\b/.test(contextLower)) {
      return 'For heavyweight kickboxing, Hoost and Schilt each have four K-1 World Grand Prix titles, while Aerts has three. For lighter fighters, Petrosyan and Buakaw each won K-1 MAX twice. The records make a strong case; the weight classes make a single ranking messy.';
    }
    return 'I do not have a reliable answer in my authored notes for that. That is a limitation of my little rulebook, not a profound statement about the universe.';
  }

  async function searchWikipedia(query, topics) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    try {
      const params = new URLSearchParams({ action: 'query', list: 'search', srsearch: query, srlimit: '5', format: 'json', origin: '*' });
      const searchResponse = await fetch(`https://en.wikipedia.org/w/api.php?${params}`, { signal: controller.signal });
      if (!searchResponse.ok) throw new Error('Wikipedia search was unavailable.');
      const searchData = await searchResponse.json();
      const hits = searchData.query?.search || [];
      if (!hits.length) return [];
      const pageParams = new URLSearchParams({ action: 'query', prop: 'extracts', exintro: '1', explaintext: '1', exchars: '210', pageids: hits.slice(0, 5).map(hit => hit.pageid).join('|'), format: 'json', origin: '*' });
      const pageResponse = await fetch(`https://en.wikipedia.org/w/api.php?${pageParams}`, { signal: controller.signal });
      if (!pageResponse.ok) throw new Error('Wikipedia summaries were unavailable.');
      const pageData = await pageResponse.json();
      const pages = pageData.query?.pages || {};
      const orderedHits = hits.slice(0, 5).map(hit => ({ ...hit, ...pages[hit.pageid] }));
      const topicWords = interests.filter(topic => topics.includes(topic.name)).flatMap(topic => topic.words);
      orderedHits.sort((a, b) => {
        const score = page => topicWords.reduce((sum, word) => sum + (phraseMatch(`${page.title} ${page.extract || ''}`, word) ? 1 : 0), 0);
        return score(b) - score(a);
      });
      return orderedHits.slice(0, 3).map(page => ({ title: page.title, extract: (page.extract || page.snippet || '').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&amp;/g, '&'), url: `https://en.wikipedia.org/?curid=${page.pageid}` }));
    } finally {
      clearTimeout(timeout);
    }
  }

  async function handleMessage(text) {
    rememberPreference(text);
    history.push({ role: 'user', text });
    appendMessage('user', text);
    input.value = '';
    const topics = matchingInterests(text);
    const searchTerms = topics.length ? `${text} ${topics.join(' ')}` : text;
    widerSearch.href = `https://www.google.com/search?q=${encodeURIComponent(searchTerms)}`;
    const shouldSearch = lookupToggle.checked;
    const typing = document.createElement('article');
    typing.className = 'message bot-message typing';
    typing.innerHTML = '<div class="message-avatar" aria-hidden="true">E</div><div class="message-content"><p class="speaker">ELIZA <time>THINKING</time></p><div class="bubble"><p>Listening to the static…</p></div></div>';
    messages.append(typing);
    messages.scrollTop = messages.scrollHeight;

    let sources = [];
    let searchFailed = false;
    if (shouldSearch) {
      try { sources = await searchWikipedia(text, topics); } catch (_) { searchFailed = true; }
    }
    typing.remove();
    let reply = makeReply(text, sources, topics, relevantMemory(text));
    if (searchFailed) reply += ' I could not reach Wikipedia just now; you can still use the wider web search.';
    appendMessage('bot', reply, sources);
    history.push({ role: 'bot', text: reply, sources });
    saveHistory();
  }

  form.addEventListener('submit', event => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text || isResponding) return;
    isResponding = true;
    input.disabled = true;
    submitButton.disabled = true;
    resetButton.disabled = true;
    forgetButton.disabled = true;
    promptButtons.forEach(button => { button.disabled = true; });
    handleMessage(text).catch(() => {
      const reply = 'I lost my place in the conversation for a moment. Could you try that again?';
      appendMessage('bot', reply);
      history.push({ role: 'bot', text: reply, sources: [] });
      saveHistory();
    }).finally(() => {
      isResponding = false;
      input.disabled = false;
      submitButton.disabled = false;
      resetButton.disabled = false;
      forgetButton.disabled = false;
      promptButtons.forEach(button => { button.disabled = false; });
      input.focus();
    });
  });

  promptButtons.forEach(button => button.addEventListener('click', () => {
    input.value = button.dataset.prompt;
    form.requestSubmit();
  }));

  resetButton.addEventListener('click', () => {
    history = [];
    try { localStorage.removeItem(storageKey); } catch (_) { /* The visible chat still resets. */ }
    messages.innerHTML = '<article class="message bot-message"><div class="message-avatar" aria-hidden="true">E</div><div class="message-content"><p class="speaker">ELIZA <time>JUST NOW</time></p><div class="bubble"><p>Hi. I’m ELIZA. The universe is mostly indifferent, but I can still listen. What’s on your mind?</p></div></div></article>';
    input.focus();
  });

  forgetButton.addEventListener('click', () => {
    memories = [];
    try { localStorage.removeItem(memoryKey); } catch (_) { /* The visible memory still clears. */ }
    renderMemory();
  });

  memoryToggle.addEventListener('change', () => {
    try { localStorage.setItem(memoryEnabledKey, String(memoryToggle.checked)); } catch (_) { /* Memory remains session-only if storage is unavailable. */ }
  });
})();
