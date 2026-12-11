import * as d3 from 'd3';

export interface MonthlyTrendPoint {
  month: string;
  total: number;
}

export interface CategorySpendPoint {
  name: string;
  value: number;
}

export function renderMonthlyTrendsChart(
  element: HTMLElement | undefined,
  data: MonthlyTrendPoint[]
): void {
  if (!element) return;
  d3.select(element).selectAll('*').remove();

  const margin = { top: 14, right: 16, bottom: 26, left: 44 };
  const containerWidth = Math.max(element.clientWidth || 340, 220);
  const width = containerWidth - margin.left - margin.right;
  const height = 196 - margin.top - margin.bottom;

  const x = d3.scaleBand().rangeRound([0, width]).padding(0.32);
  const yMax = d3.max(data, d => d.total) || 100;
  const y = d3.scaleLinear().rangeRound([height, 0]).domain([0, yMax]);

  const rootSvg = d3
    .select(element)
    .append('svg')
    .attr('width', width + margin.left + margin.right)
    .attr('height', height + margin.top + margin.bottom);

  const defs = rootSvg.append('defs');
  const grad = defs.append('linearGradient').attr('id', 'dashBarGrad').attr('x1', '0').attr('y1', '0').attr('x2', '0').attr('y2', '1');
  grad.append('stop').attr('offset', '0%').attr('stop-color', '#38bdf8').attr('stop-opacity', 0.85);
  grad.append('stop').attr('offset', '100%').attr('stop-color', '#bae6fd').attr('stop-opacity', 0.4);

  const svg = rootSvg.append('g').attr('transform', `translate(${margin.left},${margin.top})`);
  x.domain(data.map(d => d.month));

  svg
    .append('g')
    .call(d3.axisLeft(y).ticks(4).tickSize(-width).tickFormat(() => ''))
    .call(g => g.select('.domain').remove())
    .call(g => g.selectAll('line').attr('stroke', '#f1f5f9'));

  svg
    .append('g')
    .attr('transform', `translate(0,${height})`)
    .call(d3.axisBottom(x).tickSize(0))
    .call(g => g.select('.domain').attr('stroke', '#e2e8f0'))
    .attr('color', '#64748b')
    .style('font-size', '11px');

  svg
    .append('g')
    .call(d3.axisLeft(y).ticks(4).tickSize(0).tickFormat(d3.format('~s')))
    .call(g => g.select('.domain').remove())
    .attr('color', '#94a3b8')
    .style('font-size', '10px');

  svg
    .selectAll('.bar')
    .data(data)
    .enter()
    .append('rect')
    .attr('x', d => x(d.month) || 0)
    .attr('y', d => y(d.total))
    .attr('width', x.bandwidth())
    .attr('height', d => Math.max(0, height - y(d.total)))
    .attr('fill', 'url(#dashBarGrad)')
    .attr('rx', 6);

  const line = d3
    .line<MonthlyTrendPoint>()
    .x(d => (x(d.month) || 0) + x.bandwidth() / 2)
    .y(d => y(d.total))
    .curve(d3.curveMonotoneX);

  svg
    .append('path')
    .datum(data)
    .attr('fill', 'none')
    .attr('stroke', '#4f46e5')
    .attr('stroke-width', 2)
    .attr('d', line);
}

export function renderCategoryDonutChart(
  element: HTMLElement | undefined,
  data: CategorySpendPoint[]
): void {
  if (!element) return;
  d3.select(element).selectAll('*').remove();

  const top = data.slice(0, 4);
  if (top.length === 0) return;

  const size = Math.min(Math.max(element.clientWidth || 170, 140), 184);
  const radius = size / 2;

  const svg = d3
    .select(element)
    .append('svg')
    .attr('width', size)
    .attr('height', size)
    .append('g')
    .attr('transform', `translate(${size / 2},${size / 2})`);

  const color = d3
    .scaleOrdinal<string>()
    .range(['#6366f1', '#10b981', '#f43f5e', '#94a3b8']);

  const pie = d3.pie<CategorySpendPoint>().value(d => d.value).padAngle(0.03);
  const path = d3
    .arc<d3.PieArcDatum<CategorySpendPoint>>()
    .outerRadius(radius - 6)
    .innerRadius(Math.max(22, radius - 28))
    .cornerRadius(4);

  svg
    .selectAll('.arc')
    .data(pie(top))
    .enter()
    .append('path')
    .attr('d', path)
    .attr('fill', d => color(d.data.name));
}
