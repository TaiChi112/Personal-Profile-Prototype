export const EN_LABELS = {
  nav: { home: 'Home', feed: 'Feed', projects: 'Projects', library: 'Library', articles: 'Writing', blog: 'Writing', docs: 'Docs', resume: 'Resume', dashboard: 'Analytics', podcast: 'Podcast', contact: 'Contact' },
  hero: { titlePrefix: 'Hi, I\'m Anothai (TaiChi)', titleHighlight: 'Software Engineer & AI Agentic Orchestrator.', description: 'Building reliable multi-agent workflows, MCP servers, and production B2B software systems with human-in-the-loop control.', btnProjects: 'View Case Studies', btnArticles: 'Read Writing' },
  sections: {
    feed: 'Unified Feed', feedDesc: 'All engineering updates in one place.',
    projects: 'Systems & Case Studies', projectsDesc: 'Selected production systems, MCP servers, and engineering case studies.',
    articles: 'Writing', articlesDesc: 'Engineering post-mortems, architecture notes, and MCP system write-ups.',
    blog: 'Writing', blogDesc: 'Engineering post-mortems, architecture notes, and MCP system write-ups.',
    docs: 'Documentation', docsDesc: 'Guides and references in a structured view.',
    resume: 'Resume', experience: 'Experience', skills: 'Skills', education: 'Education', summary: 'Summary',
    dashboard: 'Content Analytics', dashboardDesc: 'Insights generated dynamically from the content tree using Visitor Pattern.',
    podcast: 'Tech Talks', podcastDesc: 'Technical discussions and engineering notes.',
    contact: 'Contact', contactDesc: 'Direct engineering inquiries and technical collaboration.',
  },
  actions: { readMore: 'Read more', downloadPdf: 'PDF', view: 'View', expand: 'Show Related', collapse: 'Hide Related', related: 'Related Items', search: 'Search content...', filterBy: 'Filter by', undo: 'Undo Last Action', locked: 'Premium Content', unlock: 'Unlock Access', sortBy: 'Sort by', tour: 'Start Guided Tour', tourNext: 'Next Section', tourPrev: 'Previous', tourEnd: 'End Tour', tourPause: 'Pause Tour', tourPlay: 'Resume Tour', tourSpeed: 'Speed', snapshotSave: 'Save View', snapshotLoad: 'Load View', snapshotPlaceholder: 'Snapshot name...', listen: 'Listen', playing: 'Now Playing', submit: 'Send Message', exportMd: 'Export MD', exportJson: 'Export JSON', adminActions: 'Admin Actions', cloneTemplate: 'Clone', switchChannel: 'Toggle Notification Mode' },
} as const;

export const EN_LOCALE = {
  code: 'EN',
  labels: EN_LABELS,
} as const;
