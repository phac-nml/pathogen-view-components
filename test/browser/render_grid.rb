# frozen_string_literal: true

require_relative '../test_helper'

# A counted virtual grid and its pre-rendered rows, served in offset pages by server.mjs.
# Rows use the same Rails/ViewComponent path a host rows endpoint would.
TOTAL = 2000
PAGE_SIZE = 50
COLUMNS = (1..10).map { |n| "metric_#{n}" }.freeze

view = ActionView::Base.empty
rows = Array.new(TOTAL) do |index|
  { id: format('SAM-%04d', index + 1), name: "Sample #{index + 1}" }.merge(COLUMNS.to_h { |key| [key.to_sym, index] })
end

build = lambda do |seed|
  Pathogen::DataGridComponent.new(
    rows: seed, virtual: true, sticky_columns: 1, fill_container: true, label: 'Samples',
    style: 'height: 100%; min-height: 0;',
    virtual_pagination: { total_count: TOTAL, rows_url: '/grid-rows.json', page_size: PAGE_SIZE }
  ).tap do |grid|
    grid.with_column('Sample ID', key: :id, width: 160)
    grid.with_column('Name', key: :name, width: 200)
    COLUMNS.each { |key| grid.with_column(key.tr('_', ' ').capitalize, key: key.to_sym, width: 140) }
  end
end

page = view.render(build.call(rows.first(PAGE_SIZE)))
endpoint_grid = build.call([])
row_html = rows.each_with_index.map do |row, index|
  view.render(Pathogen::DataGrid::VirtualRowComponent.new(grid: endpoint_grid, row:, global_row_index: index))
end

output = ARGV.fetch(0)
File.write(File.join(output, 'grid-rows.json'), JSON.generate(row_html))
File.write(File.join(output, 'grid.html'), <<~HTML)
  <!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8">
      <title>Pathogen data grid acceptance</title>
      <link rel="stylesheet" href="/pathogen.css">
      <style>#grid-host { width: 900px; height: 420px; display: flex; flex-direction: column; }</style>
    </head>
    <body><button id="before">Before grid</button><div id="grid-host">#{page}</div><script src="/fixture.js"></script></body>
  </html>
HTML
