import { expect, it } from 'vitest';
import { runBuild } from './run.js';
import { caseReview, parseCase } from '../app/case-codec.js';
import { deriveCaseStudy } from '../app/case-derive.js';
import { buildGraph } from '../app/selectors.js';
import { tourWarnings } from '../app/tour.js';
it('builds standalone cases with resolved nodes and sources', () => {
 const result=runBuild({write:false});
 expect(result.errors).toEqual([]);
 expect(result.index.nodes).toHaveLength(28);
 expect(Object.keys(result.references)).toEqual(['metr-huggingface-investigation','aisi-inc-2026-07-28-01','aisi-alignment-blog-2026-10-23','aisi-alignment-report-2026','murray-quantitative-risk-modeling','katzke-scenario-planning','katzke-role-of-agency']);
 expect(result.index.caseStudies!.some(d=>d.identity.analysisId==='collective-intrusion')).toBe(true);
 const doc=parseCase(result.index.caseStudies!.find(d=>d.identity.analysisId==='collective-intrusion'),result.index);
 expect(caseReview(doc,result.index)).toEqual([]);
 expect(doc.content.stories[0].occurrences.some(o=>o.node==='FM-networkpivot')).toBe(true);
 expect(buildGraph(result.index).byId.has('E-collectiveattack')).toBe(true);
 expect(deriveCaseStudy).toBeTypeOf('function');
});
it('tells the evaluation-deception case in prerequisite order, with every claim narrated and cited', () => {
 const {index}=runBuild({write:false});
 const doc=parseCase(index.caseStudies!.find(d=>d.identity.analysisId==='evaluation-deception'),index);
 expect(caseReview(doc,index)).toEqual([]);
 expect(tourWarnings(doc)).toEqual([]);
 for(const step of doc.content.presentation.steps)expect(step.caption).toContain('[@aisi-inc-2026-07-28-01]');
});
