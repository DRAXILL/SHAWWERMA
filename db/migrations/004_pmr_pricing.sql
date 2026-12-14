UPDATE menu_items
SET price = 55.00
WHERE title = 'Классическая шаверма';

UPDATE menu_items
SET price = 65.00
WHERE title = 'Сырная шаверма';

UPDATE menu_items
SET price = 62.00
WHERE title = 'Острая шаверма';

INSERT INTO menu_items (category_id, title, description, price, is_available, is_customizable, sort_order)
SELECT
  (SELECT id FROM categories ORDER BY sort_order ASC, id ASC LIMIT 1),
  'Мини шаверма',
  'Лёгкая порция классической шавермы в хрустящем лаваше',
  45.00,
  TRUE,
  TRUE,
  4
WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE title = 'Мини шаверма');

INSERT INTO menu_items (category_id, title, description, price, is_available, is_customizable, sort_order)
SELECT
  (SELECT id FROM categories ORDER BY sort_order ASC, id ASC LIMIT 1),
  'Фирменная шаверма',
  'Двойная порция мяса на гриле, сыр, свежие овощи и фирменный соус',
  72.00,
  TRUE,
  TRUE,
  5
WHERE NOT EXISTS (SELECT 1 FROM menu_items WHERE title = 'Фирменная шаверма');

UPDATE menu_sizes SET price_delta = -10.00 WHERE code = 'small';
UPDATE menu_sizes SET price_delta = 0.00 WHERE code = 'standard';
UPDATE menu_sizes SET price_delta = 18.00 WHERE code = 'large';

UPDATE menu_addons SET price = 20.00 WHERE name = 'Доп. мясо';
UPDATE menu_addons SET price = 12.00 WHERE name = 'Сыр моцарелла';
UPDATE menu_addons SET price = 8.00 WHERE name = 'Халапеньо';
UPDATE menu_addons SET price = 7.00 WHERE name = 'Помидоры';
UPDATE menu_addons SET price = 7.00 WHERE name = 'Свежие огурцы';
UPDATE menu_addons SET price = 5.00 WHERE name = 'Маринованный лук';
UPDATE menu_addons SET price = 10.00 WHERE name = 'Доп. порция овощей';

UPDATE menu_sauces SET price = 0.00 WHERE name = 'Классический белый';
UPDATE menu_sauces SET price = 0.00 WHERE name = 'Чесночный';
UPDATE menu_sauces SET price = 6.00 WHERE name = 'Острый чили';
UPDATE menu_sauces SET price = 8.00 WHERE name = 'Сырный';
UPDATE menu_sauces SET price = 8.00 WHERE name = 'Фирменный SHAWWERMA';
