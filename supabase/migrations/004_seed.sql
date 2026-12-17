-- ============================================================================
-- NorthStar FX: 004_seed.sql
-- Seeds subscription plans, site settings, courses, modules, lessons,
-- one free-preview lesson, and an introductory quiz.
-- ============================================================================

-- 1. Subscription Plans
insert into public.subscription_plans (name, description, price_cents, currency, interval, features, is_recommended, is_active, sort_order)
values
  (
    'Monthly Academy',
    'Flexible monthly access to all published forex courses, notes, audio, quizzes, and live Q&A sessions.',
    2900,
    'USD',
    'month',
    '["All 4 core forex courses","Video, audio briefings & PDF study guides","Lesson quizzes & explanations","Moderated lesson discussions","Weekly live educational classes"]'::jsonb,
    false,
    true,
    1
  ),
  (
    'Annual Academy',
    'Full-year access with two months free compared to monthly billing.',
    29000,
    'USD',
    'year',
    '["Everything in Monthly Academy","2 months free compared to monthly","Course completion certificates","Priority Q&A during live sessions"]'::jsonb,
    true,
    true,
    2
  )
on conflict do nothing;

-- 2. Default Site Settings
insert into public.site_settings (key, value)
values
  ('site_name', '"NorthStar FX"'::jsonb),
  ('contact_email', '"support@northstarfx.example"'::jsonb),
  ('maintenance_mode', 'false'::jsonb),
  ('social_links', '{"youtube":"","twitter":"","telegram":""}'::jsonb),
  ('payment_instructions', '{
    "headline": "Manual Bank Transfer or Mobile Money",
    "instructions": "Send the exact plan amount using one of the options below, include your unique payment reference in the narration, and submit your transaction ID below for verification.",
    "mobile_money": "MTN / Airtel Mobile Money: TODO - Add your merchant or phone number",
    "bank_details": "Bank: Equity Bank (TODO - Add Account Name & Account Number)",
    "approval_window": "Payments are verified manually within 24 hours."
  }'::jsonb)
on conflict (key) do nothing;

-- 3. Seed Courses, Modules, and Lessons (Section 6)
do $$
declare
  c_fund uuid;
  c_tech uuid;
  c_strat uuid;
  c_psych uuid;
  m_id uuid;
  l_preview uuid;
  q_id uuid;
begin
  -- Course 1: Forex Fundamentals (Beginner)
  insert into public.courses (title, slug, description, level, is_published, sort_order)
  values (
    'Forex Fundamentals',
    'forex-fundamentals',
    'Understand how global currency markets operate, how pairs are quoted, and how pips, spreads, and lot sizing work.',
    'beginner',
    true,
    1
  )
  on conflict (slug) do update set title = excluded.title
  returning id into c_fund;

  if not exists (select 1 from public.modules where course_id = c_fund) then
    -- Module 1.1
    insert into public.modules (course_id, title, sort_order)
    values (c_fund, 'Introduction to Forex', 1)
    returning id into m_id;

    insert into public.lessons (module_id, title, description, duration_seconds, notes_markdown, is_free_preview, is_published, sort_order)
    values (
      m_id,
      'What Is the Foreign Exchange Market?',
      'Free preview lesson explaining how currencies are exchanged globally and why risk awareness matters first.',
      420,
      E'# What Is the Foreign Exchange Market?\n\nEducational content only. Not financial advice.\n\n## Key Concepts\n- **Foreign Exchange (Forex)** is the global decentralized market where currencies are traded.\n- Currencies are always quoted in **pairs** (for example `EUR/USD`).\n- Participants include central banks, commercial banks, corporations, and retail traders.\n\n> Always learn market mechanics on a demo account before risking real capital.',
      true,
      true,
      1
    ) returning id into l_preview;

    insert into public.lessons (module_id, title, description, is_free_preview, is_published, sort_order)
    values (m_id, 'Coming soon: Market Sessions and Liquidity', 'Overview of Sydney, Tokyo, London, and New York sessions.', false, false, 2);

    -- Quiz on the free preview lesson
    insert into public.quizzes (lesson_id, title, pass_mark)
    values (l_preview, 'Forex Market Basics Check', 70)
    returning id into q_id;

    insert into public.quiz_questions (quiz_id, question, options, correct_index, explanation, sort_order)
    values
      (
        q_id,
        'How are currencies always quoted in the forex market?',
        '["As single standalone assets","In pairs comparing one currency to another","Only against gold","At a fixed daily price"]'::jsonb,
        1,
        'Forex always quotes one currency relative to another, such as EUR/USD.',
        1
      ),
      (
        q_id,
        'Which statement best describes NorthStar FX content?',
        '["Guaranteed profit signals","Automated trade execution","Educational content only, not financial advice","Managed investment accounts"]'::jsonb,
        2,
        'NorthStar FX provides strictly educational material and never gives financial advice.',
        2
      );

    -- Module 1.2
    insert into public.modules (course_id, title, sort_order)
    values (c_fund, 'Currency Pairs', 2)
    returning id into m_id;

    insert into public.lessons (module_id, title, description, is_free_preview, is_published, sort_order)
    values
      (m_id, 'Coming soon: Major, Minor, and Exotic Pairs', 'How pairs are categorized by liquidity and spread.', false, false, 1),
      (m_id, 'Coming soon: Base vs Quote Currency', 'Reading exchange rate quotes accurately.', false, false, 2);

    -- Module 1.3
    insert into public.modules (course_id, title, sort_order)
    values (c_fund, 'Pips and Spreads', 3)
    returning id into m_id;

    insert into public.lessons (module_id, title, description, is_free_preview, is_published, sort_order)
    values
      (m_id, 'Coming soon: Understanding Pips and Pipettes', 'Measuring price movement consistently.', false, false, 1),
      (m_id, 'Coming soon: Bid, Ask, and Spread Costs', 'Understanding transaction costs before opening a demo position.', false, false, 2);
  end if;

  -- Course 2: Technical Analysis (Intermediate)
  insert into public.courses (title, slug, description, level, is_published, sort_order)
  values (
    'Technical Analysis',
    'technical-analysis',
    'Learn how to read candlestick charts, identify key support and resistance levels, and interpret common indicators objectively.',
    'intermediate',
    true,
    2
  )
  on conflict (slug) do update set title = excluded.title
  returning id into c_tech;

  if not exists (select 1 from public.modules where course_id = c_tech) then
    insert into public.modules (course_id, title, sort_order) values (c_tech, 'Reading Charts', 1) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Candlestick Anatomy and Timeframes', false, false, 1),
      (m_id, 'Coming soon: Market Structure and Swing Points', false, false, 2);

    insert into public.modules (course_id, title, sort_order) values (c_tech, 'Support and Resistance', 2) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Drawing Horizontal Zones', false, false, 1),
      (m_id, 'Coming soon: Trendlines and Confluence', false, false, 2);

    insert into public.modules (course_id, title, sort_order) values (c_tech, 'Indicators', 3) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Moving Averages Explained', false, false, 1),
      (m_id, 'Coming soon: Momentum Oscillators (RSI)', false, false, 2);
  end if;

  -- Course 3: Trading Strategies (Advanced)
  insert into public.courses (title, slug, description, level, is_published, sort_order)
  values (
    'Trading Strategies',
    'trading-strategies',
    'Study how structured, rule-based trading plans are researched, tested, and documented without relying on guesswork.',
    'advanced',
    true,
    3
  )
  on conflict (slug) do update set title = excluded.title
  returning id into c_strat;

  if not exists (select 1 from public.modules where course_id = c_strat) then
    insert into public.modules (course_id, title, sort_order) values (c_strat, 'Building Strategies', 1) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Writing Clear Entry and Invalidation Rules', false, false, 1),
      (m_id, 'Coming soon: Journaling and Demo Backtesting', false, false, 2);

    insert into public.modules (course_id, title, sort_order) values (c_strat, 'Market Analysis', 2) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Top-Down Multi-Timeframe Review', false, false, 1),
      (m_id, 'Coming soon: Economic Calendar Awareness', false, false, 2);
  end if;

  -- Course 4: Trading Psychology and Risk (All levels)
  insert into public.courses (title, slug, description, level, is_published, sort_order)
  values (
    'Trading Psychology and Risk',
    'trading-psychology-and-risk',
    'Develop emotional discipline, realistic expectations, and strict capital-preservation habits.',
    'all',
    true,
    4
  )
  on conflict (slug) do update set title = excluded.title
  returning id into c_psych;

  if not exists (select 1 from public.modules where course_id = c_psych) then
    insert into public.modules (course_id, title, sort_order) values (c_psych, 'Discipline', 1) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Process Over Short-Term Outcomes', false, false, 1),
      (m_id, 'Coming soon: Pre-Session Checklists', false, false, 2);

    insert into public.modules (course_id, title, sort_order) values (c_psych, 'Emotional Control', 2) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Avoiding Revenge Trading and FOMO', false, false, 1),
      (m_id, 'Coming soon: Taking Planned Breaks After Drawdowns', false, false, 2);

    insert into public.modules (course_id, title, sort_order) values (c_psych, 'Risk Management', 3) returning id into m_id;
    insert into public.lessons (module_id, title, is_free_preview, is_published, sort_order) values
      (m_id, 'Coming soon: Position Sizing and Fixed Fractional Risk', false, false, 1),
      (m_id, 'Coming soon: Risk-to-Reward Ratios Explained', false, false, 2);
  end if;
end $$;
