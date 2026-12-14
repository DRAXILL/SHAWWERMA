CREATE TABLE IF NOT EXISTS categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

ALTER TABLE menu_items
  ADD COLUMN IF NOT EXISTS category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS notify_error TEXT;

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

INSERT INTO categories (name, sort_order)
VALUES ('Шаверма', 1)
ON CONFLICT (name) DO NOTHING;

UPDATE menu_items
SET category_id = (SELECT id FROM categories WHERE name = 'Шаверма' LIMIT 1)
WHERE category_id IS NULL;
