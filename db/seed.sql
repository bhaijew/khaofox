-- Zeelema Areas Seed Data (Sohawa, Gujar Khan & Dhok Amb)

INSERT INTO areas (name, slug)
VALUES
  ('Sohawa', 'sohawa'),
  ('Gujar Khan', 'gujar-khan'),
  ('Dhok Amb', 'dhok-amb')
ON CONFLICT (slug) DO NOTHING;
