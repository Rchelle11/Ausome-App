-- The Play section was removed; the breathing circle now lives on the For You page.
update public.educational_content
set body = replace(body,
  '(Try the breathing circle in the Play section — you can do it together with your child.)',
  '(Try the breathing circle on the For You page — you can do it together with your child.)')
where slug = 'small-ways-to-care-for-yourself';
