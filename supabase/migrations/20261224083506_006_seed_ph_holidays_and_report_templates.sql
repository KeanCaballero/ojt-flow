-- Migration 006: Seed Philippine Holidays (2026-2027) & System Default Report Templates

-- 1. Philippine Regular & Special Non-Working Holidays (2026 & 2027 reference baseline)
INSERT INTO public.holidays (organization_id, placement_id, holiday_date, name, holiday_type, country_code)
VALUES
  -- 2026 Regular Holidays
  (NULL, NULL, '2026-01-01', 'New Year''s Day', 'regular', 'PH'),
  (NULL, NULL, '2026-04-02', 'Maundy Thursday', 'regular', 'PH'),
  (NULL, NULL, '2026-04-03', 'Good Friday', 'regular', 'PH'),
  (NULL, NULL, '2026-04-09', 'Araw ng Kagitingan (Day of Valor)', 'regular', 'PH'),
  (NULL, NULL, '2026-05-01', 'Labor Day', 'regular', 'PH'),
  (NULL, NULL, '2026-06-12', 'Independence Day', 'regular', 'PH'),
  (NULL, NULL, '2026-08-31', 'National Heroes Day', 'regular', 'PH'),
  (NULL, NULL, '2026-11-30', 'Bonifacio Day', 'regular', 'PH'),
  (NULL, NULL, '2026-12-25', 'Christmas Day', 'regular', 'PH'),
  (NULL, NULL, '2026-12-30', 'Rizal Day', 'regular', 'PH'),
  -- 2026 Special Non-Working Days
  (NULL, NULL, '2026-02-17', 'Chinese New Year', 'special_non_working', 'PH'),
  (NULL, NULL, '2026-04-04', 'Black Saturday', 'special_non_working', 'PH'),
  (NULL, NULL, '2026-08-21', 'Ninoy Aquino Day', 'special_non_working', 'PH'),
  (NULL, NULL, '2026-11-01', 'All Saints'' Day', 'special_non_working', 'PH'),
  (NULL, NULL, '2026-11-02', 'All Souls'' Day', 'special_non_working', 'PH'),
  (NULL, NULL, '2026-12-08', 'Feast of the Immaculate Conception of Mary', 'special_non_working', 'PH'),
  (NULL, NULL, '2026-12-24', 'Christmas Eve', 'special_non_working', 'PH'),
  (NULL, NULL, '2026-12-31', 'Last Day of the Year', 'special_non_working', 'PH'),
  -- 2027 Regular Holidays
  (NULL, NULL, '2027-01-01', 'New Year''s Day', 'regular', 'PH'),
  (NULL, NULL, '2027-03-25', 'Maundy Thursday', 'regular', 'PH'),
  (NULL, NULL, '2027-03-26', 'Good Friday', 'regular', 'PH'),
  (NULL, NULL, '2027-04-09', 'Araw ng Kagitingan (Day of Valor)', 'regular', 'PH'),
  (NULL, NULL, '2027-05-01', 'Labor Day', 'regular', 'PH'),
  (NULL, NULL, '2027-06-12', 'Independence Day', 'regular', 'PH'),
  (NULL, NULL, '2027-08-30', 'National Heroes Day', 'regular', 'PH'),
  (NULL, NULL, '2027-11-30', 'Bonifacio Day', 'regular', 'PH'),
  (NULL, NULL, '2027-12-25', 'Christmas Day', 'regular', 'PH'),
  (NULL, NULL, '2027-12-30', 'Rizal Day', 'regular', 'PH'),
  -- 2027 Special Non-Working Days
  (NULL, NULL, '2027-02-06', 'Chinese New Year', 'special_non_working', 'PH'),
  (NULL, NULL, '2027-03-27', 'Black Saturday', 'special_non_working', 'PH'),
  (NULL, NULL, '2027-08-21', 'Ninoy Aquino Day', 'special_non_working', 'PH'),
  (NULL, NULL, '2027-11-01', 'All Saints'' Day', 'special_non_working', 'PH'),
  (NULL, NULL, '2027-11-02', 'All Souls'' Day', 'special_non_working', 'PH'),
  (NULL, NULL, '2027-12-08', 'Feast of the Immaculate Conception of Mary', 'special_non_working', 'PH'),
  (NULL, NULL, '2027-12-24', 'Christmas Eve', 'special_non_working', 'PH'),
  (NULL, NULL, '2027-12-31', 'Last Day of the Year', 'special_non_working', 'PH')
ON CONFLICT DO NOTHING;

-- 2. Four System Default Report Templates (idempotent)
INSERT INTO public.report_templates (owner_user_id, organization_id, is_system_default, name, report_type, config)
SELECT NULL, NULL, true, v.name, v.report_type, v.config::jsonb
FROM (
  VALUES
    (
      'PH OJT Daily Time Record (CSC Form 48 Style)',
      'dtr_csc48',
      '{"paperSize":"a4","orientation":"portrait","headerTitle":"DAILY TIME RECORD (OJT)","showSchoolInfo":true,"showStudentId":true,"showBreakColumns":true,"showLateUndertime":true,"showVerificationColumn":true,"showAuditFootnotes":true,"showPendingSeparately":true,"signatureBlocks":[{"label":"Certified Correct (Intern)","nameSource":"intern_full_name"},{"label":"Verified By (Immediate Supervisor)","nameSource":"primary_assigned_supervisor_or_placement_contact","titleSource":"supervisor_title"}],"customFooterNote":""}'
    ),
    (
      'Standard Multi-Session DTR',
      'dtr_standard',
      '{"paperSize":"a4","orientation":"portrait","headerTitle":"INTERNSHIP ATTENDANCE RECORD","showSchoolInfo":true,"showStudentId":true,"showBreakColumns":true,"showLateUndertime":true,"showVerificationColumn":true,"showAuditFootnotes":true,"showPendingSeparately":true,"signatureBlocks":[{"label":"Intern Signature","nameSource":"intern_full_name"},{"label":"Supervisor Signature","nameSource":"primary_assigned_supervisor_or_placement_contact","titleSource":"supervisor_title"}],"customFooterNote":""}'
    ),
    (
      'PH Weekly Accomplishment Report',
      'weekly_accomplishment',
      '{"paperSize":"a4","orientation":"portrait","headerTitle":"WEEKLY OJT ACCOMPLISHMENT REPORT","showSchoolInfo":true,"showStudentId":true,"showVerificationColumn":true,"showAuditFootnotes":false,"showPendingSeparately":true,"signatureBlocks":[{"label":"Prepared By (Intern)","nameSource":"intern_full_name"},{"label":"Noted & Reviewed By (Supervisor)","nameSource":"primary_assigned_supervisor_or_placement_contact","titleSource":"supervisor_title"}],"customFooterNote":""}'
    ),
    (
      'Monthly OJT Summary Report',
      'monthly_summary',
      '{"paperSize":"a4","orientation":"portrait","headerTitle":"MONTHLY OJT HOURS SUMMARY","showSchoolInfo":true,"showStudentId":true,"showLateUndertime":true,"showVerificationColumn":true,"showAuditFootnotes":true,"showPendingSeparately":true,"signatureBlocks":[{"label":"Intern","nameSource":"intern_full_name"},{"label":"Immediate Supervisor","nameSource":"primary_assigned_supervisor_or_placement_contact","titleSource":"supervisor_title"}],"customFooterNote":""}'
    )
) AS v(name, report_type, config)
WHERE NOT EXISTS (
  SELECT 1 FROM public.report_templates rt
  WHERE rt.is_system_default = true AND rt.report_type = v.report_type
);
