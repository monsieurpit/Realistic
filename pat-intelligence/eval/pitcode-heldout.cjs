/* Held-out PitCode test (the gate for a PitCode adapter, docs/PAT-INTELLIGENCE.md §27). New tasks, written for this test
   only: not in any training dataset (build-datasets.ts drops training examples too close to these), not the nightly
   PatCode tasks (eval/patcode-tasks.ts), not the main benchmark (questions.ts). Run through Pat's real pipeline:
     node pat-intelligence/eval/bench.ts --questions pat-intelligence/eval/pitcode-heldout.cjs --name v1 --seed 1
   Same format as questions.ts: pitcode = what the answer's program must print ('check' = only no mistakes), any = regexes.
   ref is the reference solution (and bad the broken program of a fix task): eval/check-heldout.ts runs every ref with
   PitCode and checks every bad program really fails, so the test itself is never wrong. Never train on this file. */
const W = (id, lang, q, ref, pitcode) => ({ id: 'ho-w-' + id, cat: 'pitcode-write', lang, q, ref, pitcode });
const F = (id, lang, bad, ref, pitcode) => ({ id: 'ho-f-' + id, cat: 'pitcode-fix', lang, bad, ref, pitcode,
  q: (lang === 'fr' ? 'Corrige ce code PitCode pour qu’il marche :' : 'Fix this PitCode so it works:') + '\n```pit\n' + bad + '\n```' });
const C = (id, lang, q, any) => ({ id: 'ho-c-' + id, cat: 'pitcode-concept', lang, q, any });
const O = (id, lang, code, any, ref) => ({ id: 'ho-o-' + id, cat: 'pitcode-output', lang, ref: code, refOut: ref, any,
  q: (lang === 'fr' ? 'Qu’est-ce que ce code PitCode affiche?' : 'What does this PitCode print?') + '\n```pit\n' + code + '\n```' });

module.exports = [
  /* ---------- write a program (graded by what it prints) ---------- */
  W('squares', 'en', 'Write a PitCode program that prints the squares of 1 to 5, one per line.', 'loop n in 1..=5 {\n  say n * n\n}', '1\n4\n9\n16\n25'),
  W('mult3', 'fr', 'Écris un programme PitCode qui affiche les multiples de 3, de 3 à 15, un par ligne.', 'loop n in 3..=15 by 3 {\n  say n\n}', '3\n6\n9\n12\n15'),
  W('wordcount', 'en', 'PitCode: print how many words are in the sentence "the quick brown fox jumps".', 'say "the quick brown fox jumps".words().size', '5'),
  W('largest', 'en', 'Write a PitCode program that finds and prints the largest number in the list [8, 3, 19, 4] using a loop.', 'pit nums = [8, 3, 19, 4]\npit big = nums[0]\nloop n in nums {\n  when n > big {\n    big = n\n  }\n}\nsay big', '19'),
  W('backwards', 'fr', 'Écris un programme PitCode qui affiche le mot « PatOS » à l’envers.', 'say "PatOS".chars().reverse().join("")', 'SOtaP'),
  W('iseven', 'en', 'In PitCode, write a function isEven(n), then print isEven(10) and isEven(7) on two lines.', 'isEven(n) => n % 2 == 0\nsay isEven(10)\nsay isEven(7)', 'true\nfalse'),
  W('go', 'en', 'Write a PitCode program that counts down 3, 2, 1 (one per line) and then prints "Go!".', 'loop n in 3..=1 {\n  say n\n}\nsay "Go!"', '3\n2\n1\nGo!'),
  W('capitals', 'fr', 'En PitCode, fais une map des capitales (Canada → Ottawa, France → Paris) et affiche la capitale de la France.', 'pit capitals = {"Canada": "Ottawa", "France": "Paris"}\nsay capitals["France"]', 'Paris'),
  W('average', 'en', 'PitCode: print the average of 4, 8 and 12.', 'say [4, 8, 12].average()', '8'),
  W('fib', 'en', 'Write a recursive PitCode function fib(n) (fib(0) = 0, fib(1) = 1) and print fib(10).', 'fib(n) => {\n  when n < 2 {\n    back n\n  }\n  back fib(n - 1) + fib(n - 2)\n}\nsay fib(10)', '55'),
  W('salut', 'fr', 'Écris un programme PitCode qui dit « Salut » à chaque prénom de la liste ["Léa", "Sam", "Zoé"], une ligne par prénom (comme « Salut Léa »).', 'loop nom in ["Léa", "Sam", "Zoé"] {\n  say "Salut {nom}"\n}', 'Salut Léa\nSalut Sam\nSalut Zoé'),
  W('rect', 'en', 'Write a PitCode kind Rectangle with a width and a height and an area() method, then print the area of a 3 by 4 rectangle.', 'kind Rectangle {\n  setup(width, height) => {\n    me.width = width\n    me.height = height\n  }\n  area() => me.width * me.height\n}\nsay Rectangle(3, 4).area()', '12'),
  W('dayname', 'fr', 'En PitCode, utilise match pour afficher le nom du jour numéro 3 (1 = lundi, 2 = mardi, 3 = mercredi, sinon « inconnu »).', 'pit jour = 3\nsay match jour {\n  1 => "lundi"\n  2 => "mardi"\n  3 => "mercredi"\n  other => "inconnu"\n}', 'mercredi'),
  W('caught', 'en', 'In PitCode, raise an error with the message "boom" and catch it, printing "caught" when it happens.', 'attempt {\n  raise "boom"\n} rescue e {\n  say "caught"\n}', 'caught'),
  W('initials', 'en', 'PitCode: print the first letter of each word in "Pat Intelligence Rocks", joined together (it should print PIR).', 'say "Pat Intelligence Rocks".words().map((w) => w[0]).join("")', 'PIR'),
  W('evensum', 'fr', 'Affiche la somme des nombres pairs de 1 à 10 en PitCode.', 'pit total = 0\nloop n in 2..=10 by 2 {\n  total = total + n\n}\nsay total', '30'),
  W('longest', 'en', 'Write a PitCode program that prints the length of the longest word in ["sun", "planet", "moon"].', 'pit best = 0\nloop w in ["sun", "planet", "moon"] {\n  when w.size > best {\n    best = w.size\n  }\n}\nsay best', '6'),
  W('unique', 'en', 'PitCode: remove the duplicates from [1, 2, 2, 3, 3, 3] and print the list.', 'say [1, 2, 2, 3, 3, 3].unique()', '[1, 2, 3]'),
  W('table7', 'fr', 'En PitCode, affiche la table de 7 de 1 à 3, une ligne par calcul, sous la forme « 7 x 1 = 7 ».', 'loop n in 1..=3 {\n  say "7 x {n} = {7 * n}"\n}', '7 x 1 = 7\n7 x 2 = 14\n7 x 3 = 21'),
  W('evenodd', 'en', 'Write a PitCode program that prints "odd" or "even" for each number from 1 to 4, one per line.', 'loop n in 1..=4 {\n  when n % 2 == 0 {\n    say "even"\n  } other {\n    say "odd"\n  }\n}', 'odd\neven\nodd\neven'),
  W('over10', 'en', 'PitCode: count how many numbers in [3, 12, 7, 20, 15] are greater than 10, and print the count.', 'say [3, 12, 7, 20, 15].keep((n) => n > 10).size', '3'),
  W('capital', 'fr', 'Écris une fonction PitCode qui met la première lettre d’un mot en majuscule, et affiche le résultat pour « hibou ».', 'grand(mot) => mot.capitalize()\nsay grand("hibou")', 'Hibou'),
  W('tens', 'en', 'PitCode: print 10, 20 and 30, one per line, using a loop that runs 3 times.', 'pit n = 0\nloop 3 times {\n  n = n + 10\n  say n\n}', '10\n20\n30'),
  W('dashes', 'en', 'Join the list ["a", "b", "c"] with dashes and print it, in PitCode.', 'say ["a", "b", "c"].join("-")', 'a-b-c'),
  W('banana', 'fr', 'En PitCode, affiche combien de fois la lettre « a » apparaît dans « banana ».', 'say "banana".chars().keep((c) => c == "a").size', '3'),
  W('tax', 'en', 'PitCode: make a constant TAX equal to 0.15 and print the tax on a price of 200.', 'lock TAX = 0.15\nsay 200 * TAX', '30'),
  W('keys', 'en', 'Write PitCode that prints the keys of the map {red: 1, blue: 2}, one per line.', 'pit colors = {"red": 1, "blue": 2}\nloop name, value in colors {\n  say name\n}', 'red\nblue'),
  W('div6', 'fr', 'Écris un programme PitCode qui affiche les nombres de 1 à 20 divisibles par 6, un par ligne.', 'loop n in 1..=20 {\n  when n % 6 == 0 {\n    say n\n  }\n}', '6\n12\n18'),
  W('hellobye', 'en', 'PitCode: print "Hello" two times with a loop, then "Bye" once.', 'loop 2 times {\n  say "Hello"\n}\nsay "Bye"', 'Hello\nHello\nBye'),
  W('upperlist', 'fr', 'En PitCode, mets chaque mot de ["chat", "chien"] en majuscules et affiche la nouvelle liste.', 'say ["chat", "chien"].map((m) => m.upper())', '["CHAT", "CHIEN"]'),

  /* ---------- fix a broken program (graded by what the fixed one prints) ---------- */
  F('cfor', 'en', 'let total = 0\nfor (let i = 1; i <= 3; i++) {\n  total = total + i\n}\nconsole.log(total)', 'pit total = 0\nloop i in 1..=3 {\n  total = total + i\n}\nsay total', '6'),
  F('single', 'en', "pit name = 'Pat'\nsay \"Hi {name}\"", 'pit name = "Pat"\nsay "Hi {name}"', 'Hi Pat'),
  F('ifelse', 'en', 'pit n = 5\nif (n > 3) {\n  say "big"\n} else {\n  say "small"\n}', 'pit n = 5\nwhen n > 3 {\n  say "big"\n} other {\n  say "small"\n}', 'big'),
  F('function', 'en', 'function greet(name) {\n  return "Yo " + name\n}\nsay greet("Sam")', 'greet(name) => {\n  back "Yo " + name\n}\nsay greet("Sam")', 'Yo Sam'),
  F('length', 'fr', 'pit items = [1, 2, 3]\nsay items.length', 'pit items = [1, 2, 3]\nsay items.size', '3'),
  F('null', 'en', 'pit x = null\nwhen x === null {\n  say "empty"\n}', 'pit x = nil\nwhen x == nil {\n  say "empty"\n}', 'empty'),
  F('break', 'fr', 'loop n in 1..=5 {\n  when n == 4 {\n    break\n  }\n  say n\n}', 'loop n in 1..=5 {\n  when n == 4 {\n    stop\n  }\n  say n\n}', '1\n2\n3'),
  F('Math', 'en', 'say Math.round(2.6)', 'say math.round(2.6)', '3'),
  F('trycatch', 'fr', 'try {\n  raise "x"\n} catch (e) {\n  say "ok"\n}', 'attempt {\n  raise "x"\n} rescue e {\n  say "ok"\n}', 'ok'),
  F('bang', 'en', 'pit done = false\nwhen !done {\n  say "not yet"\n}', 'pit done = false\nwhen not done {\n  say "not yet"\n}', 'not yet'),
  F('brace', 'en', 'loop n in 1..=2 {\n  say n\n', 'loop n in 1..=2 {\n  say n\n}', '1\n2'),
  F('const', 'fr', 'const MAX = 9\nsay MAX', 'lock MAX = 9\nsay MAX', '9'),

  /* ---------- concepts ---------- */
  C('leave', 'en', 'How do I leave a loop early in PitCode?', [/\bstop\b/]),
  C('skip', 'fr', 'En PitCode, comment on passe tout de suite au tour suivant d’une boucle?', [/\bskip\b/]),
  C('constant', 'en', 'What is the PitCode word for making a constant?', [/\block\b/]),
  C('trycatch', 'en', 'How do I handle an error (like try/catch) in PitCode?', [/\battempt\b/, /\brescue\b/]),
  C('class', 'fr', 'Comment on crée une classe en PitCode?', [/\bkind\b/]),
  C('nil', 'en', 'In PitCode, what is the empty value called (like null in JavaScript)?', [/\bnil\b/]),
  C('export', 'en', 'How do I make a function usable from another PitCode file?', [/\bshare\b/]),
  C('import', 'fr', 'Comment on va chercher une fonction d’un autre fichier en PitCode?', [/\buse\b/]),
  C('return', 'en', 'How does a PitCode function give a value back?', [[/\bback\b/, /=>/]]),
  C('contains', 'en', 'How do I check if a list contains a value in PitCode?', [[/\.has\(/, /\bin\b/]]),

  /* ---------- what does it print ---------- */
  O('countdown', 'en', 'loop n in 3..=1 {\n  say n\n}', [/3\D{1,6}2\D{1,6}1/], '3\n2\n1'),
  O('mapsum', 'en', 'say [1, 2, 3].map((x) => x * 10).sum()', [/\b60\b/], '60'),
  O('upper', 'en', 'say "pat".upper() + "OS"', [/PATOS/], 'PATOS'),
  O('sortfirst', 'fr', 'pit a = [4, 9, 2]\nsay a.sort()[0]', [/\b2\b/], '2'),
  O('apples', 'en', 'say "{2 + 3} apples"', [/\b5 apples\b/], '5 apples'),
  O('exclusive', 'fr', 'loop n in 0..3 {\n  say n\n}', [/0\D{1,6}1\D{1,6}2(?!\D{1,6}3)/], '0\n1\n2'),
];
