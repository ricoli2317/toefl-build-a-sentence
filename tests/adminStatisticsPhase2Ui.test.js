const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const ROOT = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");

test("Phase 2 shared header keeps every Admin entry reachable on mobile", () => {
  const shell = read("components/teacher/TeacherAppShell.tsx");
  const dashboard = read("components/TeacherDashboard.tsx");

  assert.match(shell, /href="\/teacher\/import"/);
  assert.match(shell, /teacher-button-primary hidden md:inline-flex/);
  assert.match(dashboard, /href="\/teacher\/import"/);
  assert.ok(fs.existsSync(path.join(ROOT, "app/teacher/import/page.tsx")));

  // The existing Admin navigation contract remains intact.
  for (const href of [
    "/teacher/dashboard",
    "/teacher/students",
    "/teacher/sets",
    "/teacher/reading/statistics",
    "/teacher/question-bank",
    "/admin/notifications",
    "/admin/student-bindings"
  ]) {
    assert.match(shell, new RegExp(`href: "${href.replace(/\//g, "\\/")}"`), `${href} must stay in navigation`);
  }

  assert.match(shell, /gap-2 px-3 md:gap-4 md:px-7/);
});

test("Phase 2 search clear-button CSS is scoped to statistics search fields", () => {
  const css = read("app/globals.css");
  assert.match(css, /\.statistics-search-input::-webkit-search-cancel-button/);
  assert.doesNotMatch(css, /^\s*input\[type=["']search["']\][^{]*::-webkit-search-cancel-button/m);
  assert.doesNotMatch(css, /^\s*::-webkit-search-cancel-button/m);

  const home = read("components/admin/statistics/BasStatisticsHome.tsx");
  const students = read("components/admin/statistics/BasStudentSearch.tsx");
  assert.match(home, /teacher-input statistics-search-input/);
  assert.match(students, /teacher-input statistics-search-input/);
});

test("Phase 2 shared account controls keep full labels and accessible names", () => {
  const gate = read("components/RoleGate.tsx");
  assert.match(gate, /aria-label=\{label\}/);
  assert.match(gate, /className="md:hidden"/);
  assert.match(gate, /className="hidden md:inline"/);
  assert.match(gate, /切换到学生端/);
  assert.match(gate, /切换到教师端/);

  const signOut = read("components/SignOutButton.tsx");
  assert.match(signOut, /aria-label=\{locale === "zh-CN" \? "退出登录" : "Sign out"\}/);
  assert.match(signOut, /className="md:hidden"/);
  assert.match(signOut, /className="hidden md:inline"/);
  assert.match(signOut, /退出登录/);
  assert.match(signOut, /whitespace-nowrap/);
});

test("Phase 2 student search UI uses server paging and append-only results", () => {
  const source = read("components/admin/statistics/BasStudentSearch.tsx");
  assert.match(source, /params.set\("page", "1"\)/);
  assert.match(source, /params.set\("page", String\(page \+ 1\)\)/);
  assert.match(source, /appendUniqueStudents/);
  assert.match(source, /setPage\(payload.page\)/);
  assert.match(source, /setHasMore\(payload.hasMore\)/);
  assert.match(source, /加载更多（8 名）/);
  assert.doesNotMatch(source, /items\.slice\(0, 8\)/);
});
