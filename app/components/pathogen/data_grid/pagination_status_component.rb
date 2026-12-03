# frozen_string_literal: true

# rubocop:disable Style/FormatStringToken -- I18n placeholders also form the controller's message contract.

module Pathogen
  module DataGrid
    # Persistent feedback and recovery controls outside the grid's busy region.
    class PaginationStatusComponent < Pathogen::Component
      STATUS_CLASSES = %w[
        flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[var(--pvc-color-border)]
        px-[var(--pvc-data-grid-cell-padding-x)] py-2
        text-[length:var(--type-meta)] text-[var(--pvc-color-text-muted)]
      ].freeze

      MESSAGE_DEFAULTS = {
        loading_more: 'Loading more rows…',
        loaded: { one: '%{count} row loaded.', other: '%{count} rows loaded.' },
        end: { one: '%{count} row loaded, no more to load.', other: 'All %{count} rows loaded.' },
        fetch_error: 'Unable to load more rows. Try again.',
        mismatch: 'These results have changed. Refresh the results to continue.',
        range: { one: 'Rows %{start}–%{end} · %{count} loaded', other: 'Rows %{start}–%{end} · %{count} loaded' },
        range_total: 'Rows %{start}–%{end} of %{total}',
        retry: 'Retry',
        refresh: 'Refresh results'
      }.freeze

      def initialize(grid:)
        @grid = grid
      end

      def status_classes
        class_names('pvc-data-grid__pagination', *STATUS_CLASSES)
      end

      def initial_position
        count = @grid.rows.size
        if @grid.virtual_cursor_pagination? && !@grid.virtual_total_count.nil?
          total = @grid.virtual_next_cursor.nil? ? count : @grid.virtual_total_count
          return message(:range_total, start: count.zero? ? 0 : 1, end: count, total:)
        end

        key = @grid.virtual_cursor_pagination? && @grid.virtual_next_cursor.nil? ? :end : :loaded
        message(key, count:)
      end

      STATUS_MESSAGES = {
        loading_text: :loading_more,
        loaded_text: :loaded,
        end_text: :end,
        fetch_error_text: :fetch_error,
        mismatch_text: :mismatch,
        range_text: :range,
        range_total_text: :range_total
      }.freeze

      # A counted message carries every plural form (data-loaded-text-one, ...)
      # because the browser fills in the count; the plain attribute holds the
      # "other" form for templates that read only that.
      def status_data
        STATUS_MESSAGES.each_with_object({ 'pathogen--data-grid-target': 'paginationStatus' }) do |(name, key), data|
          forms = templates(key)
          next data[name] = forms unless forms.is_a?(Hash)

          forms.each { |form, template| data[:"#{name}_#{form}"] = template }
          data[name] = forms[:other]
        end
      end

      def templates(key)
        t("pathogen.data_grid.virtual.pagination.#{key}", default: MESSAGE_DEFAULTS.fetch(key))
      end

      def message(key, **values)
        placeholders = { count: '%{count}', start: '%{start}', end: '%{end}', total: '%{total}' }
        t("pathogen.data_grid.virtual.pagination.#{key}", default: MESSAGE_DEFAULTS.fetch(key),
                                                          **placeholders.merge(values))
      end
    end
  end
end

# rubocop:enable Style/FormatStringToken
