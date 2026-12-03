-- Seed standard CRM KPI metrics (non-destructive, idempotent by unique code)
insert into public.crm_kpi_metrics (
  code, name, short_bio, category, period_types, value_type,
  min_value, max_value, scale_step, scale_labels, unit,
  target_value, default_weight, direction, scoring_method,
  achievement_cap, data_source, require_comment, require_evidence, status, version
)
values
  ('KPI-QUAL-LEADS', 'Qualified Leads', 'Leads meeting defined qualification rules during the evaluation period.', 'Sales', array['Monthly','Q1','Q2','Q3','Q4'], 'count', 0, 500, 1, '{}'::jsonb, 'leads', 40, 20, 'higher', 'target_ratio', 100, 'crm_derived', false, false, 'active', 1),
  ('KPI-NEW-OPPS', 'New Opportunities', 'Valid new sales opportunities created and qualified in the pipeline.', 'Sales', array['Weekly','Monthly'], 'count', 0, 200, 1, '{}'::jsonb, 'opps', 15, 15, 'higher', 'target_ratio', 100, 'crm_derived', false, false, 'active', 1),
  ('KPI-CLOSED-WON', 'Closed-Won Deals', 'Total number of opportunities closed as Won during the period.', 'Sales', array['Monthly','Q1','Q2','Q3','Q4'], 'count', 0, 100, 1, '{}'::jsonb, 'deals', 10, 20, 'higher', 'target_ratio', 100, 'crm_derived', false, true, 'active', 1),
  ('KPI-CONV-RATE', 'Lead Conversion Rate', 'Percentage of eligible qualified leads converted to won sales orders.', 'Sales', array['Monthly','Q1','Q2','Q3','Q4'], 'percentage', 0, 100, 1, '{}'::jsonb, '%', 25, 15, 'higher', 'target_ratio', 100, 'crm_derived', true, false, 'active', 1),
  ('KPI-WIN-RATE', 'Opportunity Win Rate', 'Won opportunities divided by total closed (won + lost) opportunities.', 'Sales', array['Q1','Q2','Q3','Q4'], 'percentage', 0, 100, 1, '{}'::jsonb, '%', 60, 15, 'higher', 'target_ratio', 100, 'crm_derived', true, false, 'active', 1),
  ('KPI-TARGET-ACH', 'Sales Target Achievement', 'Eligible closed-won sales value divided by assigned sales target.', 'Sales', array['Monthly','Q1','Q2','Q3','Q4'], 'percentage', 0, 150, 1, '{}'::jsonb, '%', 100, 25, 'higher', 'target_ratio', 100, 'crm_derived', false, false, 'active', 1),
  ('KPI-PIPE-COV', 'Pipeline Coverage Ratio', 'Open pipeline value relative to assigned sales target (minimum 4x).', 'Sales', array['Q1','Q2','Q3','Q4'], 'count', 0, 20, 1, '{}'::jsonb, 'x', 4, 20, 'higher', 'target_ratio', 100, 'crm_derived', false, false, 'active', 1),
  ('KPI-FOLLOWUP-COMP', 'Follow-up Compliance', 'Follow-ups and CRM activities completed on time vs. due follow-ups.', 'CRM Activity', array['Weekly','Monthly'], 'percentage', 0, 100, 1, '{}'::jsonb, '%', 95, 15, 'higher', 'target_ratio', 100, 'crm_derived', false, false, 'active', 1),
  ('KPI-TASK-COMP', 'Customer-Facing Productivity', 'Completed customer meetings, site visits, and assigned CRM tasks.', 'Productivity', array['Weekly','Monthly'], 'count', 0, 200, 1, '{}'::jsonb, 'tasks', 25, 10, 'higher', 'target_ratio', 100, 'crm_derived', false, false, 'active', 1),
  ('KPI-CSAT', 'Customer Satisfaction (CSAT)', 'Manager-reviewed customer feedback & responsiveness score.', 'Customer Service', array['Q1','Q2','Q3','Q4'], 'scale', 1, 5, 1, '{"1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent"}'::jsonb, 'rating', 4.5, 15, 'higher', 'target_ratio', 100, 'manual', true, false, 'active', 1),
  ('KPI-DATA-QUAL', 'CRM Data Quality', 'Completeness and accuracy of CRM lead, contact, and deal records.', 'Quality', array['Monthly','Q1','Q2','Q3','Q4'], 'scale', 1, 5, 1, '{"1":"Poor","2":"Fair","3":"Good","4":"Very Good","5":"Excellent"}'::jsonb, 'rating', 5, 10, 'higher', 'target_ratio', 100, 'manual', true, false, 'active', 1),
  ('KPI-PIPE-HYGIENE', 'Pipeline Hygiene', 'Eligible open opportunities with up-to-date stages and expected close dates.', 'Quality', array['Monthly','Q1','Q2','Q3','Q4'], 'percentage', 0, 100, 1, '{}'::jsonb, '%', 95, 10, 'higher', 'target_ratio', 100, 'crm_derived', false, false, 'active', 1)
on conflict (code) do nothing;
