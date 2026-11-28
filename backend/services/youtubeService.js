import dotenv from 'dotenv';

dotenv.config();

// Curated high-signal technical YouTube library (verified educational creators)
const CURATED_YOUTUBE_CATALOG = {
  Python: [
    {
      videoId: '_uQrJ0TkZlc',
      title: 'Python Full Course for Beginners (Mosh Hamedani)',
      channel: 'Programming with Mosh',
      difficulty: 'easy',
      duration: '6:14:07',
      tags: ['python', 'foundations', 'syntax', 'variables', 'loops', 'lists', 'functions'],
    },
    {
      videoId: 'rfscVS0vtbw',
      title: 'Learn Python - Full Course for Beginners',
      channel: 'freeCodeCamp.org',
      difficulty: 'easy',
      duration: '4:26:52',
      tags: ['python', 'foundations', 'tuples', 'dictionaries', 'oop'],
    },
    {
      videoId: 'HGOBQPFzWKo',
      title: 'Intermediate Python Programming Course',
      channel: 'freeCodeCamp.org',
      difficulty: 'medium',
      duration: '5:55:46',
      tags: ['python', 'core', 'lambda', 'collections', 'generators', 'decorators', 'exceptions'],
    },
    {
      videoId: 't5Bo1Je9EmE',
      title: 'AsyncIO in Python - Full Tutorial',
      channel: 'Tech With Tim',
      difficulty: 'hard',
      duration: '43:29',
      tags: ['python', 'advanced', 'asyncio', 'concurrency', 'threading', 'architecture'],
    },
    {
      videoId: 'FsAPt_9Bf3U',
      title: 'Python Decorators Deep Dive',
      channel: 'Corey Schafer',
      difficulty: 'hard',
      duration: '30:22',
      tags: ['python', 'decorators', 'closures', 'metaprogramming', 'advanced'],
    },
  ],
  Java: [
    {
      videoId: 'eIrMbAQSU34',
      title: 'Java Tutorial for Beginners',
      channel: 'Programming with Mosh',
      difficulty: 'easy',
      duration: '2:30:48',
      tags: ['java', 'foundations', 'jvm', 'syntax', 'variables', 'control flow'],
    },
    {
      videoId: 'A74TOX803D0',
      title: 'Java Programming for Beginners – Full Course',
      channel: 'freeCodeCamp.org',
      difficulty: 'easy',
      duration: '4:11:02',
      tags: ['java', 'foundations', 'oop', 'arrays', 'methods'],
    },
    {
      videoId: 'Qgl81fPcLc8',
      title: 'Java Full Course | Collections, Generics & Streams',
      channel: 'Amigoscode',
      difficulty: 'medium',
      duration: '4:00:00',
      tags: ['java', 'core', 'collections', 'streams', 'generics', 'oop', 'interfaces'],
    },
    {
      videoId: '1OpAgZvYXLQ',
      title: 'Java Streams API & Functional Programming',
      channel: 'Amigoscode',
      difficulty: 'medium',
      duration: '52:10',
      tags: ['java', 'streams', 'lambda', 'functional', 'core'],
    },
    {
      videoId: 'b5l5UodFzMo',
      title: 'Java Multithreading & Concurrency Complete Guide',
      channel: 'Engineering Digest',
      difficulty: 'hard',
      duration: '1:58:00',
      tags: ['java', 'advanced', 'multithreading', 'executorservice', 'completablefuture', 'locks'],
    },
  ],
  JavaScript: [
    {
      videoId: 'W6NZfCO5SIk',
      title: 'JavaScript Tutorial for Beginners: Learn JS in 1 Hour',
      channel: 'Programming with Mosh',
      difficulty: 'easy',
      duration: '48:17',
      tags: ['javascript', 'foundations', 'variables', 'arrays', 'objects', 'functions'],
    },
    {
      videoId: 'PkZNo7MFNFg',
      title: 'Learn JavaScript - Full Course for Beginners',
      channel: 'freeCodeCamp.org',
      difficulty: 'easy',
      duration: '3:26:42',
      tags: ['javascript', 'foundations', 'loops', 'scope', 'es6'],
    },
    {
      videoId: 'PoRJizFvM7s',
      title: 'Async JS Crash Course - Callbacks, Promises, Async Await',
      channel: 'Traversy Media',
      difficulty: 'medium',
      duration: '24:46',
      tags: ['javascript', 'core', 'async', 'promises', 'fetch', 'es6'],
    },
    {
      videoId: '8aGhZQkoFbQ',
      title: 'What the heck is the event loop anyway?',
      channel: 'JSConf (Philip Roberts)',
      difficulty: 'hard',
      duration: '26:52',
      tags: ['javascript', 'advanced', 'event loop', 'microtasks', 'concurrency', 'call stack'],
    },
    {
      videoId: 'vn3tm0quoqE',
      title: 'The Async Await Episode I Promised',
      channel: 'Fireship',
      difficulty: 'medium',
      duration: '12:24',
      tags: ['javascript', 'promises', 'async', 'event loop', 'architecture'],
    },
  ],
  'Machine Learning': [
    {
      videoId: 'i_LwzRVP7bg',
      title: 'Machine Learning for Everybody – Full Course',
      channel: 'freeCodeCamp.org',
      difficulty: 'easy',
      duration: '3:53:53',
      tags: ['ml', 'machine learning', 'foundations', 'numpy', 'pandas', 'regression', 'classification'],
    },
    {
      videoId: 'GwIo3gDZCVQ',
      title: 'Machine Learning Full Course - Scikit-Learn & Algorithms',
      channel: 'Edureka',
      difficulty: 'medium',
      duration: '10:00:00',
      tags: ['ml', 'core', 'svm', 'random forest', 'decision trees', 'cross-validation'],
    },
    {
      videoId: 'aircAruvnKk',
      title: 'But what is a neural network? | Deep learning chapter 1',
      channel: '3Blue1Brown',
      difficulty: 'hard',
      duration: '19:13',
      tags: ['ml', 'deep learning', 'neural networks', 'backpropagation', 'advanced'],
    },
    {
      videoId: 'J1MTU2X3M0Q',
      title: 'StatQuest: Gradient Boost & XGBoost Clearly Explained',
      channel: 'StatQuest with Josh Starmer',
      difficulty: 'medium',
      duration: '22:15',
      tags: ['ml', 'xgboost', 'boosting', 'ensembles', 'bias-variance'],
    },
    {
      videoId: 'kCc8FmEb1nY',
      title: "Let's build GPT: from scratch, in code, spelled out",
      channel: 'Andrej Karpathy',
      difficulty: 'hard',
      duration: '1:56:20',
      tags: ['ml', 'transformers', 'nlp', 'llm', 'attention', 'advanced'],
    },
  ],
  SQL: [
    {
      videoId: 'HXV3zeQKqGY',
      title: 'SQL Tutorial - Full Database Course for Beginners',
      channel: 'freeCodeCamp.org',
      difficulty: 'easy',
      duration: '4:20:38',
      tags: ['sql', 'foundations', 'crud', 'select', 'joins', 'constraints'],
    },
    {
      videoId: '7S_tz1z_5bA',
      title: 'MySQL Tutorial for Beginners [Full Course]',
      channel: 'Programming with Mosh',
      difficulty: 'easy',
      duration: '3:10:19',
      tags: ['sql', 'foundations', 'filtering', 'aggregates', 'group by'],
    },
    {
      videoId: 'Ww71knvhQ-s',
      title: 'SQL Window Functions & CTEs Masterclass',
      channel: 'Alex The Analyst',
      difficulty: 'medium',
      duration: '42:18',
      tags: ['sql', 'core', 'window functions', 'cte', 'subqueries', 'joins'],
    },
    {
      videoId: '-qNSXK7s7_w',
      title: 'Database Indexing & B-Tree Internals Explained',
      channel: 'Hussein Nasser',
      difficulty: 'hard',
      duration: '38:44',
      tags: ['sql', 'advanced', 'indexing', 'b-tree', 'explain', 'optimization', 'acid'],
    },
  ],
};

function buildSearchUrl(queryStr) {
  return `https://www.youtube.com/results?search_query=${encodeURIComponent(queryStr)}`;
}

async function fetchLiveYouTubeVideos(searchQuery, maxResults = 4) {
  const apiKey = process.env.YOUTUBE_API_KEY;
  if (!apiKey) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const searchUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&videoEmbeddable=true&maxResults=${maxResults}&q=${encodeURIComponent(searchQuery)}&key=${apiKey}`;
    const resp = await fetch(searchUrl, { signal: controller.signal });
    clearTimeout(timer);
    if (!resp.ok) return null;
    const data = await resp.json();
    const items = data.items || [];
    if (items.length === 0) return null;

    return items.map((item) => {
      const vid = item.id?.videoId;
      return {
        videoId: vid,
        title: item.snippet?.title,
        channel: item.snippet?.channelTitle,
        thumbnail: item.snippet?.thumbnails?.high?.url || item.snippet?.thumbnails?.medium?.url,
        watchUrl: `https://www.youtube.com/watch?v=${vid}`,
        embedUrl: `https://www.youtube.com/embed/${vid}`,
        searchUrl: buildSearchUrl(searchQuery),
        source: 'youtube-data-api-v3',
      };
    });
  } catch {
    return null;
  }
}

export async function recommendYouTubeVideos({
  domain = 'Python',
  topicName = '',
  difficulty = 'medium',
  query = '',
  limit = 4,
} = {}) {
  const searchQuery = [domain, topicName, query, 'tutorial'].filter(Boolean).join(' ');

  // 1. Live YouTube Data API v3 when YOUTUBE_API_KEY is configured & reachable
  const live = await fetchLiveYouTubeVideos(searchQuery, limit);
  if (live && live.length > 0) {
    return {
      source: 'youtube-data-api-v3',
      searchQuery,
      videos: live.map((v) => ({ ...v, difficulty })),
    };
  }

  // 2. Smart Curated + Relevance-Ranked Fallback
  const domainKey = Object.keys(CURATED_YOUTUBE_CATALOG).find(
    (k) => k.toLowerCase() === String(domain || '').toLowerCase()
  );

  const pool = domainKey
    ? CURATED_YOUTUBE_CATALOG[domainKey]
    : Object.values(CURATED_YOUTUBE_CATALOG).flat();

  const keywords = `${topicName} ${query} ${difficulty}`.toLowerCase().split(/\s+/).filter(Boolean);

  const ranked = pool
    .map((v) => {
      let score = 0;
      if (difficulty && v.difficulty === difficulty.toLowerCase()) score += 4;
      for (const kw of keywords) {
        if (v.title.toLowerCase().includes(kw)) score += 2.5;
        if (v.tags.some((t) => t.includes(kw) || kw.includes(t))) score += 2;
      }
      return {
        ...v,
        score,
        thumbnail: `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`,
        watchUrl: `https://www.youtube.com/watch?v=${v.videoId}`,
        embedUrl: `https://www.youtube.com/embed/${v.videoId}`,
        searchUrl: buildSearchUrl(`${domain} ${topicName || v.title}`),
        source: 'curated-rag-ranked',
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);

  return {
    source: 'curated-rag-ranked',
    searchQuery,
    videos: ranked,
  };
}
