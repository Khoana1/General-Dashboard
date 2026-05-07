import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';

const resolver = new Resolver();

const searchIssues = async ({ jql, fields = [], maxResults = 50 }) => {
  const response = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      jql,
      fields,
      maxResults,
    }),
  });

  if (!response.ok) {
    const message = await response.text();
    throw new Error(`Jira search failed: ${response.status} ${message}`);
  }

  return response.json();
};

const normalizePriority = (priorityName) => {
  const value = (priorityName || '').toLowerCase();
  if (value === 'highest') return 'Highest';
  if (value === 'high') return 'High';
  if (value === 'medium') return 'Medium';
  if (value === 'low') return 'Low';
  return null;
};

resolver.define('getDashboardData', async ({ payload }) => {
  const projectKey = payload?.projectKey;
  if (!projectKey) {
    throw new Error('Missing projectKey');
  }

  const [allIssuesResponse, projectResponse] = await Promise.all([
    searchIssues({
      jql: `project = ${projectKey} ORDER BY created DESC`,
      fields: ['summary', 'status', 'priority', 'assignee', 'updated', 'issuetype'],
      maxResults: 5000,
    }),
    api.asApp().requestJira(route`/rest/api/3/project/${projectKey}`),
  ]);

  if (!projectResponse.ok) {
    const projectError = await projectResponse.text();
    throw new Error(
      `Failed loading dashboard data: ${projectError || 'Unknown error'}`
    );
  }

  const [projectData] = await Promise.all([projectResponse.json()]);
  const allIssues = allIssuesResponse?.issues || [];

  const now = Date.now();
  const sevenDaysInMs = 7 * 24 * 60 * 60 * 1000;

  const total = allIssues.length;
  const inProgress = allIssues.filter((issue) => issue?.fields?.status?.statusCategory?.key === 'indeterminate').length;
  const done = allIssues.filter((issue) => issue?.fields?.status?.statusCategory?.key === 'done').length;
  const bugsList = allIssues.filter((issue) => issue?.fields?.issuetype?.name === 'Bug');
  const bugs = bugsList.length;

  const recentIssues = allIssues.slice(0, 10);
  const staleIssues = allIssues.filter((issue) => {
    const updated = issue?.fields?.updated;
    if (!updated) return false;
    const updatedTime = new Date(updated).getTime();
    if (Number.isNaN(updatedTime)) return false;
    return now - updatedTime >= sevenDaysInMs;
  });

  const bugPriorityCount = { Highest: 0, High: 0, Medium: 0, Low: 0 };
  bugsList.forEach((issue) => {
    const priority = normalizePriority(issue?.fields?.priority?.name);
    if (priority) {
      bugPriorityCount[priority] += 1;
    }
  });

  const todo = Math.max(total - inProgress - done, 0);

  return {
    projectKey,
    projectName: projectData?.name || projectKey,
    total,
    inProgress,
    done,
    bugs,
    statusDistribution: [
      { label: 'To Do', value: todo, color: 'var(--ds-chart-neutral-bold)' },
      { label: 'In Progress', value: inProgress, color: 'var(--ds-chart-blue-bold)' },
      { label: 'Done', value: done, color: 'var(--ds-chart-green-bold)' },
    ],
    bugPriorityDistribution: [
      { label: 'Highest', value: bugPriorityCount.Highest, color: 'var(--ds-chart-red-bold)' },
      { label: 'High', value: bugPriorityCount.High, color: 'var(--ds-chart-orange-bold)' },
      { label: 'Medium', value: bugPriorityCount.Medium, color: 'var(--ds-chart-yellow-bold)' },
      { label: 'Low', value: bugPriorityCount.Low, color: 'var(--ds-chart-teal-bold)' },
    ],
    recentIssues,
    staleIssues,
  };
});

export const handler = resolver.getDefinitions();
