-- Zeelema Areas Seed Data (Sohawa & Gujar Khan)

INSERT INTO areas (name, slug)
VALUES
  ('Sohawa', 'sohawa'),
  ('Gujar Khan', 'gujar-khan')
ON CONFLICT (slug) DO NOTHING;
