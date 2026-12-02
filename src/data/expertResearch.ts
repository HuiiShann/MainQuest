import { ExpertArticle } from '../types/database';

export interface ResearchDetail {
  citation: string;
  keyFindings: string[];
  parentTakeaways: string[];
  sourceUrl: string;
}

export const EXPERT_ARTICLES: ExpertArticle[] = [
  {
    id: 'a0000000-0000-4000-8000-000000000001',
    title: 'Gaming Disorder in ICD-11: Clinical Criteria & Prevention',
    category: 'Clinical Criteria',
    summary:
      'In ICD-11, the World Health Organization defines gaming disorder by impaired control over gaming, rising priority over daily activities, and continued play despite negative consequences for at least 12 months. Only a small proportion of players are affected; clear family routines help prevent escalation.',
    source_org: 'World Health Organization (WHO)',
    read_time_mins: 5,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000002',
    title: 'Pathological Video Game Use Among Youths: 2-Year Longitudinal Study',
    category: 'Longitudinal Study',
    summary:
      'A 2-year study of 3,034 Singapore schoolchildren (grades 3, 4, 7, and 8) found roughly 9% showed pathological gaming patterns that persisted rather than fading on their own. Greater weekly gameplay and higher impulsivity predicted problems, while depression, anxiety, and lower school grades followed as outcomes.',
    source_org: 'Gentile et al., Pediatrics (2011)',
    read_time_mins: 6,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000003',
    title: 'The Goldilocks Hypothesis: Moderate Screen Time vs. Extremes',
    category: 'Large-Scale Research',
    summary:
      'Testing 120,115 UK adolescents, Przybylski and Weinstein (2017) found an inverted-U curve: moderate, bounded screen engagement was positively linked to well-being, whereas excessive weekday use displaced sleep, exercise, and face-to-face connection.',
    source_org: 'Przybylski & Weinstein, Psychological Science (2017)',
    read_time_mins: 5,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000004',
    title: 'Active & Restrictive Parental Mediation Outperform Passive Co-Viewing',
    category: 'Meta-Analysis',
    summary:
      'A meta-analysis of 57 studies by Collier, Coyne et al. (2016) showed that clear restrictive limits and active dialogue about media choices help protect children from adverse outcomes, whereas passive co-viewing without boundaries or discussion was linked to higher media time.',
    source_org: 'Collier, Coyne et al., Developmental Psychology (2016)',
    read_time_mins: 6,
  },
  {
    id: 'a0000000-0000-4000-8000-000000000005',
    title: 'Family Media Plan: Balancing Homework, Sleep, and Earned Play',
    category: 'Parent Guide',
    summary:
      'The American Academy of Pediatrics recommends structured, age-appropriate media routines rather than ad-hoc conflict: keep screens out of bedrooms at sleep time, prioritize homework and physical activity first, and agree on predictable daily allowances together.',
    source_org: 'American Academy of Pediatrics (HealthyChildren.org)',
    read_time_mins: 5,
  },
];

export const RESEARCH_DETAILS: Record<string, ResearchDetail> = {
  'a0000000-0000-4000-8000-000000000001': {
    citation: 'World Health Organization (WHO) — International Classification of Diseases, 11th Revision (ICD-11), Gaming Disorder Q&A',
    keyFindings: [
      'Three core diagnostic features: impaired control over gaming (onset, frequency, duration), increasing priority over other life interests and daily activities, and continuation or escalation despite negative consequences.',
      'To qualify as a disorder, the pattern must be severe enough to impair personal, family, social, educational, or occupational functioning—normally evident for at least 12 months.',
      'WHO emphasizes that gaming disorder affects only a small proportion of people who engage in digital- or video-gaming activities.',
    ],
    parentTakeaways: [
      'Watch for sustained functional impairment (falling grades, chronic sleep loss, or withdrawing from family/friends), not just enthusiasm for a favorite game.',
      'Keep clear, consistent daily limits and track playtime vs. responsibilities early before habits become entrenched.',
    ],
    sourceUrl: 'https://www.who.int/news-room/q-a-detail/gaming-disorder',
  },
  'a0000000-0000-4000-8000-000000000002': {
    citation: 'Gentile, D. A., Choo, H., Liau, A., Sim, T., Li, D., Fung, D., & Khoo, A. (2011). Pediatrics, 127(2), e319–e329. DOI: 10.1542/peds.2010-1353',
    keyFindings: [
      'Tracked 3,034 elementary and secondary students (grades 3, 4, 7, and 8) in Singapore over two years; roughly 9% met criteria for pathological video game use.',
      'Greater weekly hours of play, lower social competence, and higher impulsivity acted as risk factors predicting pathological gaming.',
      'Depression, anxiety, social phobias, and poorer school performance emerged as outcomes of pathological gaming—showing it is not merely a passing phase.',
    ],
    parentTakeaways: [
      'Intervene early when gaming starts pushing aside schoolwork or friendships rather than assuming children will simply outgrow it.',
      'Pair playtime boundaries with structured offline social activities and homework milestones.',
    ],
    sourceUrl: 'https://pubmed.ncbi.nlm.nih.gov/21300757/',
  },
  'a0000000-0000-4000-8000-000000000003': {
    citation: 'Przybylski, A. K., & Weinstein, N. (2017). Psychological Science, 28(2), 204–215. DOI: 10.1177/0956797616678438',
    keyFindings: [
      'Analyzed a pre-registered representative sample of 120,115 UK adolescents to test how digital screen time relates to mental well-being.',
      'Found a non-linear "Goldilocks" (inverted-U) relationship: moderate use was positively associated with well-being compared to zero use.',
      'Negative links appeared mainly at high, excessive levels—especially on school weekdays—when screens displaced sleep, exercise, and in-person socializing.',
    ],
    parentTakeaways: [
      'Total bans can backfire socially; structured, moderate allowances (like 45–60 earned minutes after homework) hit the healthy "just right" zone.',
      'Hold stricter boundaries on school nights while allowing measured flexibility on weekends.',
    ],
    sourceUrl: 'https://doi.org/10.1177/0956797616678438',
  },
  'a0000000-0000-4000-8000-000000000004': {
    citation: 'Collier, K. M., Coyne, S. M., Rasmussen, E. E., Hawkins, A. J., Padilla-Walker, L. M., Erickson, S. E., & Memmott-Elison, M. K. (2016). Developmental Psychology (57-study meta-analysis).',
    keyFindings: [
      'Synthesized 57 studies across three parenting styles: restrictive mediation (rules on time/content), active mediation (discussing media), and co-viewing.',
      'Restrictive mediation showed a small but significant protective link against adverse outcomes (including reduced excess media time and aggression).',
      'Active mediation lowered specific risks like aggression and risky behaviors, whereas passive co-viewing without discussion or rules was linked to higher media use.',
    ],
    parentTakeaways: [
      'Combine clear, predictable limits (restrictive mediation) with calm conversations about why rules exist and what games your child enjoys (active mediation).',
      'Avoid vague or silent permission—agree explicitly on when playtime starts and ends.',
    ],
    sourceUrl: 'https://scholarsarchive.byu.edu/facpub/1785/',
  },
  'a0000000-0000-4000-8000-000000000005': {
    citation: 'American Academy of Pediatrics (AAP) — HealthyChildren.org Family Media Plan Guidelines',
    keyFindings: [
      'Consistent family media plans reduce daily conflict by turning screen rules into shared, predictable routines.',
      'AAP highlights protecting sleep (screen-free bedrooms and wind-down periods), physical play, homework completion, and screen-free family meals.',
      'Co-creating media goals helps children build internal self-regulation rather than hiding device use.',
    ],
    parentTakeaways: [
      'Use MainQuest as your shared contract: homework quests unlock game minutes and real-world rewards transparently.',
      'Set a firm evening cutoff so devices charge outside the bedroom overnight.',
    ],
    sourceUrl: 'https://www.healthychildren.org/English/family-life/Media/Pages/default.aspx',
  },
};
