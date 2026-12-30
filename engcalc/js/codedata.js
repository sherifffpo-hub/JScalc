/* Ready programs of the Coding screen: EC.codedata[lang] = [[name, {file: text}, input]]. The first one opens in a new project of that language. */
(function(root){
'use strict';
const D = {
python: [
['Hello', {'main.py': `name = input("Your name: ")
print("Hello,", name)

for i in range(1, 6):
    print(i, "squared is", i ** 2)
`}],
['Game: tic-tac-toe (XO)', {'main.py': `import os
import random

LINES = [(0, 1, 2), (3, 4, 5), (6, 7, 8), (0, 3, 6), (1, 4, 7), (2, 5, 8), (0, 4, 8), (2, 4, 6)]
board = list("123456789")


def draw():
    os.system("cls")
    print("You are X\\n")
    for r in range(0, 9, 3):
        print(" ", " | ".join(board[r:r + 3]))
        if r < 6:
            print(" ---+---+---")
    print()


def wins(p):
    return any(all(board[i] == p for i in line) for line in LINES)


def free():
    return [i for i in range(9) if board[i] not in "XO"]


def computer():
    # win if it can, stop you if it must, else choose any place
    for p in "OX":
        for i in free():
            old, board[i] = board[i], p
            good = wins(p)
            board[i] = old
            if good:
                return i
    return random.choice(free())


while True:
    draw()
    move = input("Your place: ")
    if move not in board or move in "XO":
        continue
    board[int(move) - 1] = "X"
    if wins("X"):
        end = "You win!"
    elif not free():
        end = "A draw."
    else:
        board[computer()] = "O"
        end = "The computer wins." if wins("O") else ""
    if end:
        draw()
        print(end)
        break
`}],
['Lists and functions', {'main.py': `def average(marks):
    return sum(marks) / len(marks)


marks = [78, 92, 64, 88, 71]
marks.sort(reverse=True)

print("In order:", marks)
print("Average: ", round(average(marks), 2))
print("Passed:  ", [m for m in marks if m >= 70])
`}],
['Guess the number', {'main.py': `import random

secret = random.randint(1, 100)
tries = 0

while True:
    guess = int(input("Guess from 1 to 100: "))
    tries += 1
    if guess < secret:
        print("Higher")
    elif guess > secret:
        print("Lower")
    else:
        print("Right, after", tries, "tries")
        break
`}],
['Classes', {'main.py': `from shapes import Circle, Rectangle

shapes = [Circle(3), Rectangle(4, 5), Circle(1.5)]

for s in shapes:
    print(f"{s.name:<10} area = {s.area():8.3f}")

print("Largest:", max(shapes, key=lambda s: s.area()).name)
`, 'shapes.py': `import math


class Circle:
    name = "Circle"

    def __init__(self, r):
        self.r = r

    def area(self):
        return math.pi * self.r ** 2


class Rectangle:
    name = "Rectangle"

    def __init__(self, a, b):
        self.a = a
        self.b = b

    def area(self):
        return self.a * self.b
`}],
['Bolt in tension', {'main.py': `import math

F = 20000            # load on the bolt, N
sigma = 85           # allowable stress, N/mm²

d_core = math.sqrt(4 * F / (math.pi * sigma))
d = d_core / 0.84    # core diameter is about 0.84 of the nominal one

print(f"Core diameter    = {d_core:.2f} mm")
print(f"Nominal diameter = {d:.2f} mm")

for size in [10, 12, 16, 20, 24, 30]:
    if size >= d:
        print(f"Use M{size}")
        break
`}],
['Plot: step response', {'main.py': `import numpy as np
import matplotlib.pyplot as plt

wn = 5                          # natural frequency, rad/s
t = np.linspace(0, 4, 500)

for zeta in [0.1, 0.4, 0.7]:
    wd = wn * np.sqrt(1 - zeta ** 2)
    phi = np.arccos(zeta)
    y = 1 - np.exp(-zeta * wn * t) / np.sqrt(1 - zeta ** 2) * np.sin(wd * t + phi)
    plt.plot(t, y, label=f"zeta = {zeta}")

plt.axhline(1, color="grey", linestyle="--")
plt.xlabel("time, s")
plt.ylabel("output")
plt.title("Second-order step response")
plt.legend()
plt.grid()
plt.show()
`}],
['Beam: shear and moment', {'main.py': `import numpy as np
import matplotlib.pyplot as plt

L, P, a = 6.0, 12.0, 2.0        # span m, load kN, its place m
R1 = P * (L - a) / L
R2 = P - R1
print(f"R1 = {R1:.2f} kN")
print(f"R2 = {R2:.2f} kN")
print(f"M max = {R1 * a:.2f} kN.m")

x = np.linspace(0, L, 601)
V = np.where(x < a, R1, R1 - P)
M = np.where(x < a, R1 * x, R1 * x - P * (x - a))

fig, (top, low) = plt.subplots(2, 1, figsize=(7, 5), sharex=True)
top.fill_between(x, V, alpha=0.3)
top.plot(x, V)
top.set_ylabel("V, kN")
low.fill_between(x, M, alpha=0.3)
low.plot(x, M)
low.set_ylabel("M, kN.m")
low.set_xlabel("x, m")
plt.tight_layout()
plt.show()
`}],
['Exact algebra with sympy', {'main.py': `from sympy import symbols, solve, diff, integrate, sin, factor

x = symbols("x")

print("Roots:     ", solve(x ** 2 - 5 * x + 6, x))
print("Factors:   ", factor(x ** 3 - x))
print("Derivative:", diff(x ** 2 * sin(x), x))
print("Integral:  ", integrate(x * sin(x), x))
`}],
['Read a data file', {'main.py': `import pandas as pd

table = pd.read_csv("tests.csv")
table["stress"] = table["force"] / table["area"]

print(table)
print()
print("Average stress:", round(table["stress"].mean(), 2), "N/mm²")
`, 'tests.csv': `specimen,force,area
A,15200,78.5
B,14950,78.5
C,16010,80.1
`}]
],
js: [
['Hello', {'main.js': `const name = prompt("Your name:");
console.log("Hello,", name);

for (let i = 1; i <= 5; i++) {
  console.log(\`\${i} squared is \${i ** 2}\`);
}
`}],
['Arrays and objects', {'main.js': `const students = [
  { name: "Omar", mark: 78 },
  { name: "Mona", mark: 92 },
  { name: "Ziad", mark: 64 },
];

console.table(students);

const average = students.reduce((sum, s) => sum + s.mark, 0) / students.length;
const passed = students.filter((s) => s.mark >= 70).map((s) => s.name);

console.log("Average:", average.toFixed(2));
console.log("Passed:", passed);
`}],
['Two files', {'main.js': `const { gcd, isPrime } = require("./numbers.js");

console.log("gcd(84, 36) =", gcd(84, 36));

const primes = [];
for (let n = 2; n < 50; n++) {
  if (isPrime(n)) primes.push(n);
}
console.log(primes);
`, 'numbers.js': `function gcd(a, b) {
  return b === 0 ? a : gcd(b, a % b);
}

function isPrime(n) {
  for (let d = 2; d * d <= n; d++) {
    if (n % d === 0) return false;
  }
  return n > 1;
}

module.exports = { gcd, isPrime };
`}],
['Timers and promises', {'main.js': `const wait = (ms) => new Promise((done) => setTimeout(done, ms));

for (let n = 3; n > 0; n--) {
  console.log(n);
  await wait(500);
}
console.log("Go!");
`}]
],
web: [
['Counter', {'index.html': `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Counter</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <main>
    <h1 id="n">0</h1>
    <button id="less">−</button>
    <button id="more">+</button>
  </main>
  <script src="script.js"></script>
</body>
</html>
`, 'style.css': `body {
  margin: 0;
  min-height: 100vh;
  display: grid;
  place-items: center;
  font-family: system-ui, sans-serif;
  background: #10131a;
  color: #f4f1ea;
}

main {
  text-align: center;
}

h1 {
  font-size: 96px;
  margin: 0 0 16px;
}

button {
  font-size: 28px;
  width: 72px;
  height: 56px;
  border: 0;
  border-radius: 12px;
  background: #e8452a;
  color: white;
  cursor: pointer;
}
`, 'script.js': `const n = document.getElementById("n");
let count = 0;

function show() {
  n.textContent = count;
  console.log("count =", count);
}

document.getElementById("more").addEventListener("click", () => {
  count++;
  show();
});

document.getElementById("less").addEventListener("click", () => {
  count--;
  show();
});
`}],
['Pendulum on a canvas', {'index.html': `<!doctype html>
<html>
<head>
  <meta charset="utf-8">
  <title>Pendulum</title>
  <link rel="stylesheet" href="style.css">
</head>
<body>
  <canvas id="c" width="480" height="360"></canvas>
  <label>Length <input id="len" type="range" min="80" max="260" value="200"></label>
  <script src="script.js"></script>
</body>
</html>
`, 'style.css': `body {
  margin: 0;
  display: grid;
  justify-items: center;
  gap: 8px;
  padding: 12px;
  font-family: system-ui, sans-serif;
}

canvas {
  max-width: 100%;
  background: #f4f1ea;
  border-radius: 12px;
}
`, 'script.js': `const canvas = document.getElementById("c");
const ctx = canvas.getContext("2d");
const len = document.getElementById("len");
let angle = 0.9;
let speed = 0;

function step() {
  const L = Number(len.value);
  const g = 9.81 * 60;
  for (let i = 0; i < 4; i++) {
    speed += (-g / L) * Math.sin(angle) * (1 / 240);
    angle += speed * (1 / 240) * 2;
  }
  const x = 240 + L * Math.sin(angle);
  const y = 40 + L * Math.cos(angle);
  ctx.clearRect(0, 0, 480, 360);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(240, 40);
  ctx.lineTo(x, y);
  ctx.stroke();
  ctx.fillStyle = "#e8452a";
  ctx.beginPath();
  ctx.arc(x, y, 18, 0, 2 * Math.PI);
  ctx.fill();
  requestAnimationFrame(step);
}

step();
`}]
],
c: [
['Hello', {'main.c': `#include <stdio.h>

int main(void) {
  printf("Hello\\n\\n");

  for (int i = 1; i <= 5; i++) {
    printf("%d squared is %d\\n", i, i * i);
  }
  return 0;
}
`}],
['Game: guess the number', {'main.c': `#include <stdio.h>
#include <stdlib.h>
#include <time.h>

int main(void) {
  srand(time(NULL));
  int secret = rand() % 100 + 1, guess = 0, tries = 0;

  while (guess != secret) {
    printf("Guess from 1 to 100: ");
    if (scanf("%d", &guess) != 1) return 0;
    tries++;
    if (guess < secret) printf("Higher\\n");
    else if (guess > secret) printf("Lower\\n");
  }
  printf("Right, after %d tries\\n", tries);
  return 0;
}
`}],
['Read two numbers', {'main.c': `#include <stdio.h>

int main(void) {
  double a, b;
  if (scanf("%lf %lf", &a, &b) != 2) {
    printf("Write two numbers in the Input box\\n");
    return 1;
  }
  printf("Sum = %g\\nProduct = %g\\n", a + b, a * b);
  return 0;
}
`}, '12 5\n'],
['Arrays and pointers', {'main.c': `#include <stdio.h>

void swap(int *a, int *b) {
  int t = *a;
  *a = *b;
  *b = t;
}

void sort(int *v, int n) {
  for (int i = 0; i < n - 1; i++) {
    for (int j = 0; j < n - 1 - i; j++) {
      if (v[j] > v[j + 1]) swap(&v[j], &v[j + 1]);
    }
  }
}

int main(void) {
  int v[] = {7, 2, 9, 4, 1};
  int n = sizeof v / sizeof v[0];
  sort(v, n);
  for (int i = 0; i < n; i++) printf("%d ", v[i]);
  printf("\\n");
  return 0;
}
`}],
['Structs and a header', {'main.c': `#include <stdio.h>
#include "vec.h"

int main(void) {
  Vec a = {3, 4}, b = {1, -2};
  Vec s = add(a, b);
  printf("a + b = (%.1f, %.1f)\\n", s.x, s.y);
  printf("|a| = %.2f\\n", length(a));
  return 0;
}
`, 'vec.h': `#ifndef VEC_H
#define VEC_H

typedef struct {
  double x, y;
} Vec;

Vec add(Vec a, Vec b);
double length(Vec v);

#endif
`, 'vec.c': `#include <math.h>
#include "vec.h"

Vec add(Vec a, Vec b) {
  Vec r = {a.x + b.x, a.y + b.y};
  return r;
}

double length(Vec v) {
  return sqrt(v.x * v.x + v.y * v.y);
}
`}]
],
cpp: [
['Hello', {'main.cpp': `#include <iostream>
using namespace std;

int main() {
  cout << "Hello" << endl << endl;

  for (int i = 1; i <= 5; i++) {
    cout << i << " squared is " << i * i << endl;
  }
  return 0;
}
`}],
['Game: tic-tac-toe (XO)', {'main.cpp': `#include <iostream>
#include <cstdlib>
using namespace std;

char board[9] = {'1', '2', '3', '4', '5', '6', '7', '8', '9'};

void draw() {
  system("cls");
  cout << "Tic-tac-toe" << endl << endl;
  for (int i = 0; i < 9; i += 3) {
    cout << "  " << board[i] << " | " << board[i + 1] << " | " << board[i + 2] << endl;
    if (i < 6) cout << " ---+---+---" << endl;
  }
  cout << endl;
}

bool wins(char p) {
  int lines[8][3] = {{0, 1, 2}, {3, 4, 5}, {6, 7, 8}, {0, 3, 6}, {1, 4, 7}, {2, 5, 8}, {0, 4, 8}, {2, 4, 6}};
  for (auto &l : lines)
    if (board[l[0]] == p && board[l[1]] == p && board[l[2]] == p) return true;
  return false;
}

int main() {
  char player = 'X';
  int moves = 0;

  while (moves < 9) {
    draw();
    int place;
    cout << "Player " << player << ", choose a place: ";
    if (!(cin >> place)) {
      if (cin.eof()) return 0;
      cin.clear();
      cin.ignore(1000, '\\n');
      continue;
    }
    if (place < 1 || place > 9 || board[place - 1] == 'X' || board[place - 1] == 'O') continue;

    board[place - 1] = player;
    moves++;
    if (wins(player)) {
      draw();
      cout << player << " wins!" << endl;
      return 0;
    }
    player = player == 'X' ? 'O' : 'X';
  }
  draw();
  cout << "A draw." << endl;
}
`}],
['Game: snake (arrow keys)', {'main.cpp': `#include <iostream>
#include <vector>
#include <cstdlib>
#include <ctime>
#include <conio.h>
#include <windows.h>
using namespace std;

const int W = 30, H = 15;
struct Point {
  int x, y;
};

void put(int x, int y, char c, int color) {
  COORD at = {(SHORT)x, (SHORT)y};
  HANDLE h = GetStdHandle(STD_OUTPUT_HANDLE);
  SetConsoleCursorPosition(h, at);
  SetConsoleTextAttribute(h, color);
  cout << c;
}

int main() {
  srand(time(0));
  system("cls");
  for (int x = 0; x < W; x++) {
    put(x, 0, '#', 8);
    put(x, H - 1, '#', 8);
  }
  for (int y = 0; y < H; y++) {
    put(0, y, '#', 8);
    put(W - 1, y, '#', 8);
  }

  vector<Point> snake = {{8, 7}, {7, 7}, {6, 7}};
  Point food = {20, 7};
  int dx = 1, dy = 0, score = 0;
  bool alive = true;

  while (alive) {
    if (_kbhit()) {
      int k = _getch();
      if (k == 0 || k == 224) k = _getch();   // an arrow key comes in two parts
      if ((k == 72 || k == 'w') && dy == 0) {
        dx = 0;
        dy = -1;
      }
      else if ((k == 80 || k == 's') && dy == 0) {
        dx = 0;
        dy = 1;
      }
      else if ((k == 75 || k == 'a') && dx == 0) {
        dx = -1;
        dy = 0;
      }
      else if ((k == 77 || k == 'd') && dx == 0) {
        dx = 1;
        dy = 0;
      }
      else if (k == 27) break;
    }

    Point head = {snake[0].x + dx, snake[0].y + dy};
    if (head.x == 0 || head.x == W - 1 || head.y == 0 || head.y == H - 1) alive = false;
    for (Point p : snake) if (p.x == head.x && p.y == head.y) alive = false;
    if (!alive) break;

    snake.insert(snake.begin(), head);
    if (head.x == food.x && head.y == food.y) {
      score++;
      food = {1 + rand() % (W - 2), 1 + rand() % (H - 2)};
    } else {
      put(snake.back().x, snake.back().y, ' ', 7);
      snake.pop_back();
    }
    put(food.x, food.y, '*', 12);
    put(head.x, head.y, 'O', 10);
    put(0, H, ' ', 7);
    cout << "Score " << score << "   (arrows to move, Esc to leave)";
    Sleep(dy ? 170 : 110);
  }
  put(0, H + 1, ' ', 7);
  cout << "Game over. Score: " << score << endl;
}
`}],
['Read two numbers', {'main.cpp': `#include <iostream>
using namespace std;

int main() {
  double a, b;
  if (!(cin >> a >> b)) {
    cout << "Write two numbers in the Input box" << endl;
    return 1;
  }
  cout << "Sum = " << a + b << endl;
  cout << "Product = " << a * b << endl;
  return 0;
}
`}, '12 5\n'],
['Vectors and sort', {'main.cpp': `#include <algorithm>
#include <iomanip>
#include <iostream>
#include <numeric>
#include <vector>
using namespace std;

int main() {
  vector<int> marks = {78, 92, 64, 88, 71};
  sort(marks.begin(), marks.end());

  for (int m : marks) cout << m << " ";
  cout << endl;

  double avg = accumulate(marks.begin(), marks.end(), 0.0) / marks.size();
  cout << fixed << setprecision(2) << "Average = " << avg << endl;
  return 0;
}
`}],
['Classes', {'main.cpp': `#include <iostream>
#include <memory>
#include <vector>
using namespace std;

class Shape {
public:
  virtual ~Shape() = default;
  virtual string name() const = 0;
  virtual double area() const = 0;
};

class Circle : public Shape {
  double r;
public:
  explicit Circle(double r) : r(r) {}
  string name() const override { return "Circle"; }
  double area() const override { return 3.14159265 * r * r; }
};

class Rectangle : public Shape {
  double a, b;
public:
  Rectangle(double a, double b) : a(a), b(b) {}
  string name() const override { return "Rectangle"; }
  double area() const override { return a * b; }
};

int main() {
  vector<unique_ptr<Shape>> shapes;
  shapes.push_back(make_unique<Circle>(3));
  shapes.push_back(make_unique<Rectangle>(4, 5));
  for (const auto& s : shapes) cout << s->name() << ": " << s->area() << endl;
  return 0;
}
`}],
['Gear pair', {'main.cpp': `#include <cmath>
#include <iostream>
using namespace std;

int main() {
  double P, n1;
  int z1, z2;
  cin >> P >> n1 >> z1 >> z2;   // kW, rpm, teeth, teeth

  double i = double(z2) / z1;
  double n2 = n1 / i;
  double T1 = 9550 * P / n1;
  double T2 = T1 * i;

  cout << "Ratio    = " << i << endl;
  cout << "Speed 2  = " << n2 << " rpm" << endl;
  cout << "Torque 1 = " << T1 << " N.m" << endl;
  cout << "Torque 2 = " << T2 << " N.m" << endl;
  return 0;
}
`}, '7.5 1450 20 50\n']
],
java: [
['Hello', {'Main.java': `public class Main {
  public static void main(String[] args) {
    System.out.println("Hello\\n");

    for (int i = 1; i <= 5; i++) {
      System.out.println(i + " squared is " + i * i);
    }
  }
}
`}],
['Game: guess the number', {'Main.java': `import java.util.Random;
import java.util.Scanner;

public class Main {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    int secret = new Random().nextInt(20) + 1, tries = 0;

    while (true) {
      System.out.print("Guess from 1 to 20: ");
      int guess = in.nextInt();
      tries++;
      if (guess < secret) System.out.println("Higher");
      else if (guess > secret) System.out.println("Lower");
      else break;
    }
    System.out.println("Right, after " + tries + " tries");
  }
}
`}],
['Read two numbers', {'Main.java': `import java.util.Scanner;

public class Main {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    if (!in.hasNextDouble()) {
      System.out.println("Write two numbers in the Input box");
      return;
    }
    double a = in.nextDouble();
    double b = in.nextDouble();
    System.out.println("Sum = " + (a + b));
    System.out.println("Product = " + a * b);
  }
}
`}, '12 5\n'],
['Classes in two files', {'Main.java': `import java.util.ArrayList;
import java.util.List;

public class Main {
  public static void main(String[] args) {
    List<Student> list = new ArrayList<>();
    list.add(new Student("Omar", 78));
    list.add(new Student("Mona", 92));
    list.add(new Student("Ziad", 64));

    list.sort((a, b) -> b.mark() - a.mark());
    for (Student s : list) {
      System.out.println(s);
    }
  }
}
`, 'Student.java': `import java.util.Locale;

public class Student {
  private final String name;
  private final int mark;

  public Student(String name, int mark) {
    this.name = name;
    this.mark = mark;
  }

  public int mark() {
    return mark;
  }

  @Override
  public String toString() {
    return String.format(Locale.US, "%-6s %3d", name, mark);
  }
}
`}],
['Exceptions', {'Main.java': `public class Main {
  static double divide(double a, double b) {
    if (b == 0) {
      throw new IllegalArgumentException("b must not be zero");
    }
    return a / b;
  }

  public static void main(String[] args) {
    System.out.println(divide(10, 4));
    try {
      System.out.println(divide(1, 0));
    } catch (IllegalArgumentException e) {
      System.out.println("Error: " + e.getMessage());
    }
  }
}
`}]
],
cs: [
['Hello', {'Program.cs': `using System;

class Program {
  static void Main() {
    Console.WriteLine("Hello\\n");

    for (int i = 1; i <= 5; i++) {
      Console.WriteLine($"{i} squared is {i * i}");
    }
  }
}
`}],
['Read two numbers', {'Program.cs': `using System;

class Program {
  static void Main() {
    string[] p = (Console.ReadLine() ?? "").Split(' ');
    if (p.Length < 2) {
      Console.WriteLine("Write two numbers in the Input box");
      return;
    }
    double a = double.Parse(p[0]);
    double b = double.Parse(p[1]);
    Console.WriteLine($"Sum = {a + b}");
    Console.WriteLine($"Product = {a * b}");
  }
}
`}, '12 5\n'],
['Lists and LINQ', {'Program.cs': `using System;
using System.Collections.Generic;
using System.Linq;

class Program {
  static void Main() {
    var marks = new List<int> { 78, 92, 64, 88, 71 };

    var passed = marks.Where(m => m >= 70).OrderByDescending(m => m);
    Console.WriteLine(string.Join(", ", passed));
    Console.WriteLine($"Average = {marks.Average()}");
  }
}
`}]
]};
if (typeof module !== 'undefined' && module.exports) module.exports = D; else root.EC.codedata = D;
})(typeof window !== 'undefined' ? window : globalThis);
