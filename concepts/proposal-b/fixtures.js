/* DEV ONLY. Stress-test content for layout resilience (?fixture=long|short|extra|reorder).
   Each fixture mutates a copy of content.json at load time; the approved copy is never edited.
   Not shipped with the public proposal. */
window.Fixtures = (function () {
  const clone = o => JSON.parse(JSON.stringify(o));
  const F = {
    long(c) {
      c.sections[1].headline = 'Three considered ways to bring NOVA online, each one sized to match where your practice is today and where you hope it will be next year.';
      c.packages[0].name = 'Foundation Starter Edition';
      c.packages[0].description += ' Designed for people who are just starting out and want a polished page they can share with referral partners, colleagues and community contacts straight away, without learning anything technical first.';
      c.packages[1].highlights.push({ id: 'p-long', text: 'A seventh highlight line that is intentionally much longer than the others so the card has to grow taller without clipping anything' });
      c.packages[2].name = 'Business Growth and Organizational Outreach';
      c.enhancements.items[1].name = 'Business card design with QR code, including print-ready files for two professional print shops';
      c.enhancements.items[4].name = 'Professional email signature, set up and tested in your two most-used email apps';
      c.domains.options[1].name = 'recoverwithnovarecoveryservicesonline.com';
      c.comparison.groups.flatMap(g => g.rows).find(r => r.id === 'descriptions').values.p = 'Collaborative writing, with two rounds of reviewing every page together';
      c.support.technical.items.push({ id: 'technical-long', text: 'Adjusting how a page looks after the original build when something is clearly broken' });
      c.terms[3].text += ' ' + c.terms[3].text;
    },
    short(c) {
      c.sections.forEach(s => { s.headline = s.headline.split(' ').slice(0, 3).join(' ') + '.'; });
      c.packages.forEach(p => { p.description = p.description.split(' ').slice(0, 5).join(' ') + '.'; p.highlights = p.highlights.slice(0, 1); });
      c.packages[0].name = 'Basic'; c.packages[1].name = 'Plus'; c.packages[2].name = 'Pro';
      c.enhancements.items.forEach(e => { e.name = e.name.split(' ').slice(0, 2).join(' '); });
      c.terms = c.terms.slice(0, 3);
    },
    extra(c) {
      c.packages.push({ id: 'x', name: 'Signature', price: 2400, weeks: 4, recommended: false,
        description: 'Everything in Business Growth, plus extended writing support and a second round of organizational pages.',
        highlights: ['10 pages', 'Everything in Business Growth', '5 hours of content updates within 120 days'],
        pages: [...c.packages[2].pages.slice(0, 6), { key: 'training', label: 'Trainings' }, { key: 'supervision', label: 'Supervision' }, { key: 'blog', label: 'Journal' }, { key: 'contact', label: 'Contact' }] });
      c.comparison.groups.forEach(g => g.rows.forEach(r => { r.values.x = r.values.g; }));
      c.comparison.groups[c.comparison.groups.length - 1].rows.splice(3, 0, { id: 'extra1', label: 'A brand-new comparison row added by the editor', values: { f: false, p: 'Basic', g: 'Full', x: 'Full, plus workshop' } });
      c.comparison.groups[2].rows.push({ id: 'extra2', label: 'Newsletter signup form', values: { f: false, p: false, g: true, x: true } });
      c.enhancements.items.splice(2, 0, { id: 'photo', name: 'Photo editing for up to ten images', priceType: 'fixed', price: 120 });
      c.enhancements.items.splice(3, 0, { id: 'news', name: 'Newsletter signup form', priceType: 'fixed', price: 60, includedBy: 'extra2' });
      c.domains.options.push({ name: 'novarecoverycoaching.com', status: 'available' });
      c.terms.push({ id: 'extra', title: 'An additional term', open: false, text: 'This is an extra term added through the editor to confirm lists grow without breaking the layout.' });
      c.timeline.steps.push({ owner: 'you', title: 'Celebrate', text: 'Share the news with your community' });
    },
    reorder(c) {
      const move = (id, to) => { const i = c.sections.findIndex(s => s.id === id), [s] = c.sections.splice(i, 1); c.sections.splice(to, 0, s); };
      move('support', 5);                         // support before investment
      c.sections.find(s => s.id === 'timeline').visible = false;
      c.sections.find(s => s.id === 'terms').visible = false;
    },
  };
  return { names: Object.keys(F), apply(c, name) { if (!name || !F[name]) return c; const d = clone(c); F[name](d); return d; } };
})();
