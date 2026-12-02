import { FORMAT, type Catalog, type Process } from './types';

export const sampleCatalog: Catalog = {
  format: FORMAT,
  roles: [
    { id: 'buchhaltung', name: 'Buchhaltung' },
    { id: 'kostenstelle', name: 'Kostenstellenverantwortliche/r' },
    { id: 'gf', name: 'Geschäftsführung' },
  ],
  systems: [
    { id: 'outlook', name: 'Outlook' },
    { id: 'erp', name: 'ERP' },
    { id: 'ocr', name: 'OCR-Eingangsrechnung', description: 'Automatische Rechnungserfassung' },
    { id: 'workflow', name: 'Freigabe-Workflow' },
  ],
};

export const sampleProcess: Process = {
  format: FORMAT,
  id: 'rechnungsfreigabe',
  name: 'Rechnungsfreigabe',
  description: 'Eingangsrechnungen prüfen, freigeben und buchen.',
  owner: 'Finance',
  tags: ['finance', 'p2p'],
  variants: {
    as_is: {
      description: 'Papier- und mailbasiert, Freigaben per Mail.',
      steps: [
        { id: 'start', type: 'start', name: 'Rechnung geht ein', next: [{ to: 's1' }] },
        {
          id: 's1',
          type: 'task',
          name: 'Rechnung abtippen',
          role: 'buchhaltung',
          system: 'erp',
          duration_min: 10,
          pain_points: ['Manuelles Abtippen', 'Tippfehler'],
          next: [{ to: 's2' }],
        },
        {
          id: 's2',
          type: 'task',
          name: 'Freigabe per Mail anfragen',
          role: 'buchhaltung',
          system: 'outlook',
          duration_min: 5,
          next: [{ to: 's3' }],
        },
        {
          id: 's3',
          type: 'task',
          name: 'Rechnung prüfen und freigeben',
          role: 'kostenstelle',
          system: 'outlook',
          duration_min: 15,
          pain_points: ['Mails gehen unter', 'Keine Erinnerung'],
          next: [{ to: 'd1' }],
        },
        {
          id: 'd1',
          type: 'decision',
          name: 'Betrag > 5.000 €?',
          next: [
            { to: 's4', when: 'ja' },
            { to: 's5', when: 'nein' },
          ],
        },
        { id: 's4', type: 'task', name: 'Zweitfreigabe', role: 'gf', duration_min: 10, next: [{ to: 's5' }] },
        { id: 's5', type: 'task', name: 'Rechnung buchen', role: 'buchhaltung', system: 'erp', duration_min: 5, next: [{ to: 'end' }] },
        { id: 'end', type: 'end', name: 'Rechnung gebucht' },
      ],
    },
    to_be: {
      description: 'Automatische Erfassung, Freigabe im Workflow.',
      steps: [
        { id: 'start', type: 'start', name: 'Rechnung geht ein', next: [{ to: 't1' }] },
        {
          id: 't1',
          type: 'task',
          name: 'Rechnung automatisch erfassen',
          system: 'ocr',
          duration_min: 1,
          replaces: ['s1'],
          next: [{ to: 't2' }],
        },
        {
          id: 't2',
          type: 'task',
          name: 'Freigabe im Workflow',
          role: 'kostenstelle',
          system: 'workflow',
          duration_min: 5,
          replaces: ['s2', 's3'],
          next: [{ to: 'd1' }],
        },
        {
          id: 'd1',
          type: 'decision',
          name: 'Betrag > 5.000 €?',
          next: [
            { to: 's4', when: 'ja' },
            { to: 's5', when: 'nein' },
          ],
        },
        { id: 's4', type: 'task', name: 'Zweitfreigabe', role: 'gf', system: 'workflow', duration_min: 5, next: [{ to: 's5' }] },
        { id: 's5', type: 'task', name: 'Rechnung buchen', role: 'buchhaltung', system: 'erp', duration_min: 2, next: [{ to: 'end' }] },
        { id: 'end', type: 'end', name: 'Rechnung gebucht' },
      ],
    },
  },
  kpis: [
    { name: 'Durchlaufzeit', unit: 'Tage', as_is: 7, to_be: 2 },
    { name: 'Fehlerquote', unit: '%', as_is: 4, to_be: 1 },
  ],
};
