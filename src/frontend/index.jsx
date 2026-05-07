import React, { useCallback, useEffect, useState } from 'react';
import ForgeReconciler, {
  Badge,
  BarChart,
  Box,
  Button,
  DonutChart,
  DynamicTable,
  EmptyState,
  Heading,
  Inline,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Tab,
  TabList,
  TabPanel,
  Tabs,
  Text,
  useProductContext,
  xcss,
} from '@forge/react';
import { invoke } from '@forge/bridge';

const cardStyle = xcss({
  padding: 'space.200',
  backgroundColor: 'elevation.surface.raised',
  borderRadius: 'border.radius.200',
  boxShadow: 'elevation.shadow.raised',
  minWidth: '120px',
  minHeight: '120px',
  flexGrow: '1',
  flexBasis: '0',
});

const staleEmptyStyle = xcss({
  backgroundColor: 'color.background.success',
  borderColor: 'color.border.success',
  borderStyle: 'solid',
  borderWidth: 'border.width',
  borderRadius: 'border.radius.200',
  padding: 'space.200',
});

const statBadgeSlotStyle = xcss({
  minHeight: '24px',
});

const issuesTableHead = {
  cells: [
    { key: 'key', content: 'Key', isSortable: true },
    { key: 'summary', content: 'Summary', isSortable: false },
    { key: 'status', content: 'Status', isSortable: false },
    { key: 'priority', content: 'Priority', isSortable: false },
    { key: 'assignee', content: 'Assignee', isSortable: false },
    { key: 'updated', content: 'Updated', isSortable: false },
  ],
};

const ENABLE_HARDCODED_STALE_DEMO = true;

const HARDCODED_STALE_ISSUES = [
  {
    key: 'DEMO-701',
    fields: {
      summary: 'Demo stale issue for recording',
      status: { name: 'In Progress' },
      priority: { name: 'High' },
      assignee: { displayName: 'Demo User' },
      updated: '2026-04-15T09:00:00.000+0000',
    },
  },
];

const formatUpdated = (value) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString();
};

const toRows = (issues = []) =>
  issues.map((issue) => ({
    key: issue.key,
    cells: [
      { key: 'key', content: <Text weight="bold">{issue.key}</Text> },
      { key: 'summary', content: <Text>{issue.fields?.summary || '-'}</Text> },
      { key: 'status', content: <Lozenge>{issue.fields?.status?.name || 'Unknown'}</Lozenge> },
      { key: 'priority', content: <Text>{issue.fields?.priority?.name || '-'}</Text> },
      { key: 'assignee', content: <Text>{issue.fields?.assignee?.displayName || 'Unassigned'}</Text> },
      { key: 'updated', content: <Text>{formatUpdated(issue.fields?.updated)}</Text> },
    ],
  }));

const StatCard = ({ title, value, appearance }) => (
  <Box xcss={cardStyle}>
    <Stack space="space.050" alignInline="center">
      <Text size="small" color="color.text.subtle">
        {title}
      </Text>
      <Heading as="h4">{value}</Heading>
      <Box xcss={statBadgeSlotStyle}>
        {appearance ? <Lozenge appearance={appearance}>{title}</Lozenge> : null}
      </Box>
    </Stack>
  </Box>
);

const App = () => {
  const context = useProductContext();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const projectKey = context?.extension?.project?.key;

  const loadDashboard = useCallback(async () => {
    if (!projectKey) return;
    setLoading(true);
    setError(null);
    try {
      const result = await invoke('getDashboardData', { projectKey });
      setData(result);
    } catch (err) {
      setError(err.message || 'Failed to load dashboard');
    } finally {
      setLoading(false);
    }
  }, [projectKey]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (!context) {
    return <Spinner size="large" label="Loading project context..." />;
  }

  if (loading) {
    return <Spinner size="large" label="Loading dashboard..." />;
  }

  if (error) {
    return (
      <SectionMessage appearance="error" title="Cannot load dashboard data">
        <Text>{error}</Text>
        <Button appearance="primary" onClick={loadDashboard}>
          Retry
        </Button>
      </SectionMessage>
    );
  }

  if (!data) {
    return (
      <SectionMessage appearance="warning" title="No data returned">
        <Text>Dashboard data is empty. Try refresh.</Text>
      </SectionMessage>
    );
  }

  const staleIssuesForView = ENABLE_HARDCODED_STALE_DEMO
    ? [...HARDCODED_STALE_ISSUES, ...(data.staleIssues || [])]
    : data.staleIssues || [];

  return (
    <Stack space="space.300">
      <Inline alignInline="end">
        <Button appearance="subtle" onClick={loadDashboard}>
          Refresh
        </Button>
      </Inline>

      <Tabs id="project-health-dashboard">
        <TabList>
          <Tab>Overview</Tab>
          <Tab>Issues</Tab>
          <Tab>
            Stale<Badge appearance="removed">{staleIssuesForView.length}</Badge>
          </Tab>
          <Tab>Bugs Chart</Tab>
        </TabList>

        <TabPanel>
          <Stack space="space.200">
            <Inline space="space.150" shouldWrap>
              <StatCard title="Total" value={data.total} />
              <StatCard title="In Progress" value={data.inProgress} appearance="inprogress" />
              <StatCard title="Done" value={data.done} appearance="success" />
              <StatCard title="Bugs" value={data.bugs} appearance={data.bugs > 0 ? 'removed' : undefined} />
            </Inline>

            <DonutChart
              title="Status Distribution"
              data={data.statusDistribution}
              labelAccessor="label"
              valueAccessor="value"
              colorAccessor="label"
            />
          </Stack>
        </TabPanel>

        <TabPanel>
          <DynamicTable
            head={issuesTableHead}
            rows={toRows(data.recentIssues)}
            rowsPerPage={10}
            defaultSortKey="key"
            defaultSortOrder="ASC"
            emptyView={
              <EmptyState
                header="No issues found"
                description="This project does not have any issues yet."
              />
            }
          />
        </TabPanel>

        <TabPanel>
          {staleIssuesForView.length === 0 ? (
            <Box xcss={staleEmptyStyle}>
              <EmptyState
                header="Great! No stale issues"
                description="All issues were updated in the last 7 days."
              />
            </Box>
          ) : (
            <DynamicTable
              head={issuesTableHead}
              rows={toRows(staleIssuesForView)}
              rowsPerPage={10}
              defaultSortKey="key"
              defaultSortOrder="ASC"
            />
          )}
        </TabPanel>

        <TabPanel>
          <BarChart
            title="Bugs by Priority"
            data={data.bugPriorityDistribution}
            xAccessor="label"
            yAccessor="value"
            colorAccessor="label"
          />
        </TabPanel>
      </Tabs>
    </Stack>
  );
};

ForgeReconciler.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
