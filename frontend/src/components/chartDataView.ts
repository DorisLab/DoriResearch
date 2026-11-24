import type { SeriesModel } from 'echarts';
import { registerPostUpdate } from 'echarts/core';
import type { DataView } from '../../ui/DataView';

type SeriesData = ReturnType<SeriesModel['getData']>;
type Model = Parameters<Parameters<typeof registerPostUpdate>[0]>[0];
const models = new WeakMap<HTMLElement, Model>();
registerPostUpdate((model, api) => models.set(api.getDom(), model));

// Read the processed series after legend selection, transforms and dataZoom.
export function chartDataView(element: HTMLElement): DataView {
  const model = models.get(element);
  if (!model) throw Error('图表正在读取');
  const columns = ['系列'];
  const records: Map<string, string>[] = [];
  model.eachSeries((series) => {
    const data = series.getData();
    const fields = seriesFields(series, data);
    const key = series.name.startsWith('series\0') ? series.subType : series.name;
    for (let index = 0; index < data.count(); index++) {
      const record = new Map([['系列', key]]);
      const item = data.getName(index);
      if (!series.coordinateSystem && item) record.set('名称', item);
      const visible = appendValues(record, fields, data, index);
      if (!visible) continue;
      for (const label of record.keys()) if (!columns.includes(label)) columns.push(label);
      records.push(record);
    }
  });
  return { columns, rows: records.map((row) => columns.map((c) => row.get(c) ?? '—')) };
}

function seriesFields(series: SeriesModel, data: SeriesData) {
  const dims = data.dimensions.filter((dim) => !data.getDimensionInfo(dim).isExtraCoord);
  const axes = series.coordinateSystem?.getAxes?.() ?? [];
  return dims.map((dim) => {
    const info = data.getDimensionInfo(dim);
    const axis = axes.find((a) => a.dim === info.coordDim);
    const axisName = axis?.model?.get('name') as string | undefined;
    const name =
      info.displayName || (info.coordDim === 'x' && axis?.type === 'category' ? '类别' : dim);
    const label = axisName && name !== axisName ? name + '（' + axisName + '）' : name;
    return { dim, info, axis, label };
  });
}
function appendValues(
  record: Map<string, string>,
  fields: ReturnType<typeof seriesFields>,
  data: SeriesData,
  index: number,
) {
  for (const { dim, info, axis, label } of fields) {
    const value = data.get(dim, index);
    if (axis && typeof value === 'number' && Number.isFinite(value) && !axis.scale.contain(value)) {
      return false;
    }
    const category = typeof value === 'number' ? info.ordinalMeta?.categories[value] : value;
    record.set(label, String(category ?? displayValue(value, info.type === 'time')));
  }
  return true;
}

function displayValue(value: string | number, time: boolean) {
  if (Number.isNaN(value)) return '—';
  return time && typeof value === 'number' ? new Date(value).toISOString() : String(value);
}
