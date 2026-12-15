# frozen_string_literal: true

require 'view_component_test_case'

module Pathogen
  # Tests for Pathogen::DataGridComponent rendering behavior.
  class DataGridComponentTest < ViewComponentTestCase
    # rubocop:disable-next Metrics/BlockLength
    test 'renders grid with caption and sticky columns' do
      render_inline(Pathogen::DataGridComponent.new(
                      caption: 'Sample grid',
                      sticky_columns: 1,
                      rows: [
                        { id: 'S-001', name: 'Sample one' },
                        { id: 'S-002', name: 'Sample two' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector '.pvc-data-grid__table[aria-labelledby]'
      assert_selector '.pvc-data-grid__table[aria-describedby]'
      assert_selector '.pvc-data-grid[data-controller~="pathogen--data-grid"]'
      assert_selector '.pvc-data-grid[class*="rounded-(--pvc-radius-panel)"]'
      assert_selector '.pvc-data-grid__table[role="grid"]'
      assert_selector '.pvc-data-grid__row[role="row"]', count: 3
      assert_selector '.pvc-data-grid__caption', text: 'Sample grid'
      assert_no_selector '.pvc-data-grid--multi-sticky'
      assert_selector 'th.pvc-data-grid__cell--header[role="columnheader"][tabindex="-1"]'
      assert_selector 'th.pvc-data-grid__cell--header > span.pvc-data-grid__header-label', count: 2
      assert_selector 'th.pvc-data-grid__cell--sticky[style*="--pvc-data-grid-sticky-left: 0px"]'
      assert_selector 'td.pvc-data-grid__cell--body[role="gridcell"]', text: 'Sample one'
      assert_no_selector 'th[aria-colindex]'
      assert_no_selector 'td[aria-colindex]'
      assert_selector 'tbody tr:first-child td:first-child[tabindex="0"]'
      assert_selector 'tbody tr:first-child td:nth-child(2)[tabindex="-1"]'
      assert_selector '.pvc-data-grid__keyboard-help',
                      text: 'Keyboard: Arrow keys move cells; Enter or F2 enters controls; Escape returns to the grid.'
    end

    test 'adds multi sticky class when more than one sticky column is active' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 2,
                      rows: [
                        { id: 'S-050', name: 'Sample fifty', status: 'Active' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 220)
        grid.with_column('Status', key: :status)
      end

      assert_selector '.pvc-data-grid.pvc-data-grid--multi-sticky'
    end

    test 'adds fill class when fill_container is enabled' do
      render_inline(Pathogen::DataGridComponent.new(
                      fill_container: true,
                      rows: [
                        { id: 'S-061', name: 'Sample sixty-one' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name)
      end

      assert_selector '.pvc-data-grid.pvc-data-grid--fill'
      assert_selector '.pvc-data-grid--fill > .pvc-data-grid__scroll'
    end

    test 'renders canonical toolbar band and defaults toolbar controls to grid id' do
      render_inline(Pathogen::DataGridComponent.new(
                      id: 'samples-grid',
                      rows: [
                        { id: 'S-061', name: 'Sample sixty-one' }
                      ]
                    )) do |grid|
        grid.with_toolbar(label: 'Sample actions') do
          ActionController::Base.helpers.tag.button(
            'Select all',
            type: 'button',
            tabindex: -1,
            data: { 'pathogen--toolbar-target': 'item' }
          )
        end
        grid.with_toolbar_complement do
          ActionController::Base.helpers.tag.input(type: 'search', id: 'grid-search')
        end
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name)
      end

      assert_selector '.pvc-data-grid.pvc-data-grid--with-toolbar'
      assert_selector '.pvc-data-grid__toolbar-band'
      assert_selector '.pvc-data-grid__toolbar-band [role="toolbar"][aria-controls="samples-grid"]'
      assert_selector '.pvc-data-grid__toolbar-complement #grid-search[type="search"]'
      assert_selector '.pvc-data-grid--with-toolbar > .pvc-data-grid__scroll.rounded-t-none'
    end

    test 'uses explicit toolbar controls when provided through data grid toolbar slot' do
      render_inline(Pathogen::DataGridComponent.new(
                      id: 'samples-grid',
                      rows: [
                        { id: 'S-062', name: 'Sample sixty-two' }
                      ]
                    )) do |grid|
        grid.with_toolbar(label: 'Sample actions', controls: 'selection-grid') do
          ActionController::Base.helpers.tag.button(
            'Select all',
            type: 'button',
            tabindex: -1,
            data: { 'pathogen--toolbar-target': 'item' }
          )
        end
        grid.with_column('ID', key: :id, width: 120)
      end

      assert_selector '.pvc-data-grid__toolbar-band [role="toolbar"][aria-controls="selection-grid"]'
      assert_no_selector '.pvc-data-grid__toolbar-band [role="toolbar"][aria-controls="samples-grid"]'
    end

    test 'uses default aria-label when no caption is provided' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-001', name: 'Sample one' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_no_selector '.pvc-data-grid__caption'
      assert_no_selector '.pvc-data-grid__table[aria-labelledby]'
      assert_selector '.pvc-data-grid__table[aria-label="Data grid"]'
      assert_selector '.pvc-data-grid__table[aria-describedby]'
    end

    test 'translates the default aria-label' do
      I18n.with_locale(:fr) do
        render_inline(Pathogen::DataGridComponent.new(rows: [{ id: 'S-001' }])) do |grid|
          grid.with_column('ID', key: :id, width: 120)
        end
      end

      assert_selector '.pvc-data-grid__table[aria-label="Grille de données"]'
    end

    test 'names the grid with a label' do
      render_inline(Pathogen::DataGridComponent.new(rows: [{ id: 'S-001' }], label: 'Samples')) do |grid|
        grid.with_column('ID', key: :id, width: 120)
      end

      assert_selector '.pvc-data-grid__table[aria-label="Samples"]'
      assert_no_selector '.pvc-data-grid__table[aria-labelledby]'
    end

    test 'names the grid by an existing heading over a caption or label' do
      render_inline(Pathogen::DataGridComponent.new(
                      rows: [{ id: 'S-001' }], caption: 'Caption', label: 'Samples', labelled_by: 'samples-heading'
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
      end

      assert_selector '.pvc-data-grid__table[aria-labelledby="samples-heading"]'
      assert_no_selector '.pvc-data-grid__table[aria-label]'
    end

    test 'prefers the caption over a label' do
      render_inline(Pathogen::DataGridComponent.new(
                      rows: [{ id: 'S-001' }], caption: 'Caption', label: 'Samples'
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
      end

      assert_selector '.pvc-data-grid__table[aria-labelledby]'
      assert_no_selector '.pvc-data-grid__table[aria-label]'
    end

    test 'does not apply sticky when width is missing' do
      render_inline(Pathogen::DataGridComponent.new(
                      caption: 'Grid without widths',
                      sticky_columns: 1,
                      rows: [
                        { id: 'S-010', name: 'Sample zero' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id)
        grid.with_column('Name', key: :name)
      end

      assert_no_selector 'th.pvc-data-grid__cell--sticky'
    end

    test 'renders custom cell blocks and defaults to key lookup' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-003', name: 'Sample three' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id)
        grid.with_column('Name') { |row| ActionController::Base.helpers.content_tag(:strong, row[:name]) }
      end

      assert_selector 'td.pvc-data-grid__cell--body', text: 'S-003'
      assert_selector 'strong', text: 'Sample three'
    end

    test 'preserves the receiver of custom cell blocks' do
      render_inline(Pathogen::DataGridComponent.new(
                      rows: [{ name: 'Sample three' }]
                    )) do |grid|
        grid.with_column('Name') { |row| custom_cell_label(row) }
      end

      assert_selector 'td.pvc-data-grid__cell--body', text: 'Custom: Sample three'
    end

    test 'active cell owns roving tabindex even when it contains interactive elements' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-301' },
                        { id: 'S-302' }
                      ]
                    )) do |grid|
        grid.with_column('Actions') do |row|
          ActionController::Base.helpers.safe_join(
            [
              ActionController::Base.helpers.link_to("View #{row[:id]}", "/samples/#{row[:id]}"),
              ActionController::Base.helpers.button_tag("Edit #{row[:id]}", type: 'button')
            ],
            ' '
          )
        end
      end

      # The cell (not its interactive descendants) owns tabindex="0" as the roving
      # tabindex entry point. The controller transfers focus to interactive descendants
      # on Enter/F2 (widget mode), per WAI-ARIA grid pattern.
      assert_selector(
        'tbody tr:first-child td:first-child[tabindex="0"][data-pathogen--data-grid-has-interactive="true"]'
      )
      assert_selector 'tbody tr:first-child td:first-child a[tabindex="-1"]'
      assert_selector 'tbody tr:first-child td:first-child button[tabindex="-1"]'
      assert_selector 'tbody tr:nth-child(2) td:first-child a[tabindex="-1"]'
      assert_selector 'tbody tr:nth-child(2) td:first-child button[tabindex="-1"]'
    end

    test 'applies sticky left offset when provided without width' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-020', name: 'Sample twenty' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, sticky: true, sticky_left: 24)
        grid.with_column('Name', key: :name)
      end

      assert_selector 'th.pvc-data-grid__cell--sticky[style*="--pvc-data-grid-sticky-left: 24px"]'
    end

    test 'accepts sticky left offset values with CSS units' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-022', name: 'Sample twenty-two' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, sticky: true, sticky_left: 'calc(10ch + 8px)')
        grid.with_column('Name', key: :name)
      end

      assert_selector 'th.pvc-data-grid__cell--sticky[style*="--pvc-data-grid-sticky-left: calc(10ch + 8px)"]'
    end

    test 'normalizes numeric widths to px units' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-021', name: 'Sample twenty-one' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 96)
        grid.with_column('Name', key: :name, width: '180px')
      end

      assert_selector 'th[style*="--pvc-data-grid-col-width: 96px"]'
      assert_selector 'th[style*="--pvc-data-grid-col-width: 180px"]'
    end

    test 'renders custom header content when provided' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-030', name: 'Sample thirty' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, header_content: -> { 'Custom ID' })
        grid.with_column('Name', key: :name)
      end

      assert_selector 'th', text: 'Custom ID'
      assert_selector 'th', text: 'Name'
      assert_no_selector 'th span.pvc-data-grid__header-label', text: 'Custom ID'
      assert_selector 'th span.pvc-data-grid__header-label', text: 'Name'
    end

    test 'renders empty state when rows are blank' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: []
                    )) do |grid|
        grid.with_column('ID', key: :id)
        grid.with_empty_state { 'No rows' }
      end

      assert_selector '.pvc-data-grid__scroll', text: 'No rows'
      assert_no_selector '.pvc-data-grid__table'
    end

    test 'renders default empty state when rows are blank and no empty_state slot is provided' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: []
                    )) do |grid|
        grid.with_column('ID', key: :id)
      end

      assert_selector '.pvc-data-grid__empty-state-text',
                      text: 'No rows found. Try adjusting filters or refreshing the data.'
      assert_no_selector '.pvc-data-grid__table'
    end

    test 'renders default error state container for non-empty rows' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-001', name: 'Sample one' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector '.pvc-data-grid__error-state[role="alert"][hidden]', visible: :all
      assert_selector '.pvc-data-grid__error-state-title', text: 'Unable to load grid content', visible: :all
      assert_selector '.pvc-data-grid__error-state-message',
                      text: 'Something went wrong while rendering this grid. Refresh or try again.',
                      visible: :all
      assert_selector '.pvc-data-grid__state .pvc-data-grid__table'
    end

    test 'renders custom error state slot content' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-001', name: 'Sample one' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_error_state do
          ActionController::Base.helpers.content_tag(:p, 'Custom runtime failure', class: 'custom-error-state')
        end
      end

      assert_selector '.pvc-data-grid__error-state .custom-error-state',
                      text: 'Custom runtime failure',
                      visible: :all
    end

    test 'localizes default empty-state and keyboard-help copy' do
      I18n.with_locale(:fr) do
        render_inline(Pathogen::DataGridComponent.new(
                        sticky_columns: 0,
                        rows: [
                          { id: 'S-001', name: 'Sample one' }
                        ]
                      )) do |grid|
          grid.with_column('ID', key: :id, width: 120)
          grid.with_column('Name', key: :name, width: 200)
        end

        assert_selector '.pvc-data-grid__keyboard-help',
                        text: 'Clavier : les flèches déplacent les cellules; ' \
                              'Entrée ou F2 active les contrôles; Échap revient à la grille.'
      end

      I18n.with_locale(:fr) do
        render_inline(Pathogen::DataGridComponent.new(
                        sticky_columns: 0,
                        rows: []
                      )) do |grid|
          grid.with_column('ID', key: :id)
        end

        assert_selector '.pvc-data-grid__empty-state-text',
                        text: 'Aucune ligne trouvée. Essayez d’ajuster les filtres ou d’actualiser les données.'
      end
    end

    test 'localizes default error-state copy' do
      I18n.with_locale(:fr) do
        render_inline(Pathogen::DataGridComponent.new(
                        sticky_columns: 0,
                        rows: [
                          { id: 'S-001', name: 'Sample one' }
                        ]
                      )) do |grid|
          grid.with_column('ID', key: :id, width: 120)
        end

        assert_selector '.pvc-data-grid__error-state-title',
                        text: 'Impossible de charger le contenu de la grille',
                        visible: :all
        assert_selector '.pvc-data-grid__error-state-message',
                        text: 'Un problème est survenu pendant l’affichage de cette grille. ' \
                              'Actualisez la page ou réessayez.',
                        visible: :all
      end
    end

    test 'initial header cells are not tabbable' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-041', name: 'Sample forty-one' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id)
        grid.with_column('Name', key: :name)
      end

      assert_selector 'thead th[tabindex="-1"]', count: 2
    end

    test 'declarative interactive: true column marks cell as interactive' do
      render_inline(Pathogen::DataGridComponent.new(
                      rows: [{ name: 'Alpha' }]
                    )) do |grid|
        grid.with_column('Action', key: :name, interactive: true)
      end

      assert_selector 'td[data-pathogen--data-grid-has-interactive="true"]'
    end

    test 'declarative interactive: true column removes its widgets from the tab order' do
      render_inline(Pathogen::DataGridComponent.new(virtual: true, rows: [{ id: 'S-1' }, { id: 'S-2' }])) do |grid|
        grid.with_column('Action', interactive: true) do |row|
          ActionController::Base.helpers.button_tag("Edit #{row[:id]}", type: 'button')
        end
      end

      assert_selector 'div[role="gridcell"][data-pathogen--data-grid-has-interactive="true"]', count: 2
      assert_selector 'div[role="gridcell"] button[tabindex="-1"]', count: 2
      assert_no_selector 'div[role="gridcell"] button:not([tabindex])'
    end

    test 'declarative interactive: true column keeps plain text escaped' do
      render_inline(Pathogen::DataGridComponent.new(rows: [{ name: '<b>Alpha</b>' }])) do |grid|
        grid.with_column('Action', key: :name, interactive: true)
      end

      assert_selector 'td[data-pathogen--data-grid-has-interactive="true"]', text: '<b>Alpha</b>'
      assert_no_selector 'td b'
    end

    # rubocop:disable-next Metrics/BlockLength
    test 'renders live region, metadata warning, and footer slots outside scroll container' do
      render_inline(Pathogen::DataGridComponent.new(
                      sticky_columns: 0,
                      rows: [
                        { id: 'S-040', name: 'Sample forty' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id)
        grid.with_live_region do
          ActionController::Base.helpers.content_tag(:div, 'Live region', class: 'test-live-region')
        end
        grid.with_metadata_warning do
          ActionController::Base.helpers.content_tag(:div, 'Warning', class: 'test-metadata-warning')
        end
        grid.with_footer do
          ActionController::Base.helpers.content_tag(:div, 'Footer', class: 'test-footer')
        end
      end

      assert_selector '.pvc-data-grid > .test-live-region'
      assert_selector '.pvc-data-grid > .test-metadata-warning'
      assert_selector '.pvc-data-grid > .pvc-data-grid__scroll + .pvc-data-grid__scroll-hint[hidden]',
                      visible: :all
      assert_selector(
        '.pvc-data-grid > .pvc-data-grid__scroll + .pvc-data-grid__scroll-hint + ' \
        '.pvc-data-grid__keyboard-help + .test-footer'
      )
      assert_selector '.pvc-data-grid > .test-live-region + .test-metadata-warning + .pvc-data-grid__scroll'
      assert_no_selector '.pvc-data-grid__scroll .test-live-region'
      assert_no_selector '.pvc-data-grid__scroll .test-metadata-warning'
      assert_no_selector '.pvc-data-grid__scroll .test-footer'
    end

    # === Virtual mode tests ===

    test 'virtual mode renders div-based grid instead of table elements' do
      render_inline(Pathogen::DataGridComponent.new(
                      caption: 'Virtual grid',
                      virtual: true,
                      rows: [
                        { id: 'S-001', name: 'Sample one' },
                        { id: 'S-002', name: 'Sample two' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      # No native table elements
      assert_no_selector 'table'
      assert_no_selector 'thead'
      assert_no_selector 'tbody'
      assert_no_selector 'tr'
      assert_no_selector 'th'
      assert_no_selector 'td'

      # Div-based grid with ARIA roles
      assert_selector '.pvc-data-grid--virtual'
      assert_selector 'div[role="grid"]'
      assert_selector 'div[role="grid"][aria-describedby]'
      assert_selector 'div[role="row"]', count: 3 # 1 header + 2 body rows
      assert_selector 'div[role="columnheader"]', count: 2
      assert_selector 'div[role="gridcell"]', count: 4 # 2 rows × 2 columns
      assert_selector '.pvc-data-grid__virtual-status', text: 'Loading rows…'

      # Caption
      assert_selector '.pvc-data-grid__caption', text: 'Virtual grid'
    end

    # rubocop:disable-next Metrics/BlockLength
    test 'virtual and non-virtual variants keep column and row content parity' do
      rows = [
        { sample_id: 'S-501', name: 'Aurora basin', status: 'Ready' },
        { sample_id: 'S-502', name: 'Prairie creek', status: 'Queued' }
      ]

      render_variant = lambda do |virtual|
        render_inline(Pathogen::DataGridComponent.new(
                        caption: virtual ? 'Virtual parity' : 'Fallback parity',
                        sticky_columns: 1,
                        virtual: virtual,
                        rows: rows
                      )) do |grid|
          grid.with_column('Sample ID', key: :sample_id, width: 160)
          grid.with_column('Name', key: :name, width: 260)
          grid.with_column('Status', key: :status, width: 160)
        end

        Nokogiri::HTML.fragment(rendered_content)
      end

      non_virtual = render_variant.call(false)
      virtual = render_variant.call(true)

      assert_equal(
        non_virtual.css('[role="columnheader"]').map { |node| node.text.strip },
        virtual.css('[role="columnheader"]').map { |node| node.text.strip }
      )

      assert_equal(
        non_virtual.css('tbody tr:first-child [role="gridcell"]').map { |node| node.text.strip },
        virtual.css('[role="row"][aria-rowindex="2"] [role="gridcell"]').map { |node| node.text.strip }
      )
    end

    test 'virtual mode localizes status copy and exposes translated data attributes' do
      I18n.with_locale(:fr) do
        render_inline(Pathogen::DataGridComponent.new(
                        caption: 'Grille virtuelle',
                        virtual: true,
                        rows: [
                          { id: 'S-001', name: 'Sample one' }
                        ]
                      )) do |grid|
          grid.with_column('ID', key: :id, width: 120)
        end

        assert_selector '.pvc-data-grid__virtual-status',
                        text: 'Chargement des lignes…'
        assert_selector '.pvc-data-grid__virtual-status[data-loaded-text="Lignes chargées."]'
      end
    end

    test 'virtual mode sets aria-rowcount and aria-colcount on the grid' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [
                        { id: 'S-001', name: 'Alpha' },
                        { id: 'S-002', name: 'Beta' },
                        { id: 'S-003', name: 'Gamma' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector 'div[role="grid"][aria-rowcount="4"]' # 3 data + 1 header
      assert_selector 'div[role="grid"][aria-colcount="2"]'
    end

    test 'virtual mode sets aria-rowindex on each row' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [
                        { id: 'S-001', name: 'Alpha' },
                        { id: 'S-002', name: 'Beta' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      # Header row has aria-rowindex 1 (ARIA 1-based)
      assert_selector 'div[role="row"][aria-rowindex="1"] div[role="columnheader"]'
      # Data rows
      assert_selector 'div[role="row"][aria-rowindex="2"] div[role="gridcell"]'
      assert_selector 'div[role="row"][aria-rowindex="3"] div[role="gridcell"]'
    end

    test 'virtual mode preserves roving tabindex with first body cell active' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [
                        { id: 'S-001', name: 'Alpha' },
                        { id: 'S-002', name: 'Beta' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      # First body cell is active (tabindex="0")
      assert_selector 'div[role="gridcell"][tabindex="0"]', count: 1
      # All other cells are tabindex="-1"
      assert_selector 'div[role="gridcell"][tabindex="-1"]', count: 3
      assert_selector 'div[role="columnheader"][tabindex="-1"]', count: 2
    end

    test 'virtual mode applies data-grid Stimulus controller' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [{ id: 'S-001' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
      end

      assert_selector '.pvc-data-grid[data-controller~="pathogen--data-grid"]'
      assert_selector 'div[data-pathogen--data-grid-target="grid"]'
      assert_selector 'div[data-pathogen--data-grid-target="scrollContainer"]'
    end

    test 'virtual mode exposes lane metadata contract on grid root' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      sticky_columns: 1,
                      rows: [{ id: 'S-001', name: 'Alpha' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector(
        'div[role="grid"]' \
        '[data-pvc-data-grid-row-height]' \
        '[data-pvc-data-grid-row-overscan]' \
        '[data-pvc-data-grid-column-overscan]' \
        '[data-pvc-data-grid-pinned-count]' \
        '[data-pvc-data-grid-column-widths]'
      )
    end

    test 'virtual mode cell data attributes match non-virtual convention' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [{ id: 'S-001', name: 'Alpha' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector(
        'div[role="gridcell"]' \
        '[data-pathogen--data-grid-target="cell"]' \
        '[data-pathogen--data-grid-row-index="1"]' \
        '[data-pathogen--data-grid-column-index="0"]' \
        '[data-pathogen--data-grid-has-interactive="false"]'
      )
      assert_selector(
        'div[role="gridcell"]' \
        '[data-pathogen--data-grid-row-index="1"]' \
        '[data-pathogen--data-grid-column-index="1"]'
      )
    end

    test 'virtual mode renders pinned and center lanes with stable logical column hooks' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      sticky_columns: 1,
                      rows: [{ id: 'S-001', name: 'Alpha', status: 'Ready' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
        grid.with_column('Status', key: :status, width: 160)
      end

      assert_selector '.pvc-data-grid__lane[data-pvc-data-grid-lane="pinned"]'
      assert_selector '.pvc-data-grid__lane[data-pvc-data-grid-lane="center"]'
      assert_selector(
        '.pvc-data-grid__lane[data-pvc-data-grid-lane="center"] ' \
        'div[role="columnheader"][data-pvc-data-grid-virtual-col-index="1"]'
      )
      assert_selector(
        '.pvc-data-grid__lane[data-pvc-data-grid-lane="center"] ' \
        'div[role="gridcell"][data-pvc-data-grid-virtual-col-index="2"]'
      )
      assert_no_selector(
        '.pvc-data-grid__lane[data-pvc-data-grid-lane="pinned"] ' \
        '[data-pvc-data-grid-virtual-col-index]'
      )
    end

    test 'virtual mode preserves global aria-colindex values across lane split' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      sticky_columns: 1,
                      rows: [{ id: 'S-001', name: 'Alpha', status: 'Ready' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
        grid.with_column('Status', key: :status, width: 160)
      end

      assert_selector 'div[role="columnheader"][aria-colindex="1"]', text: 'ID'
      assert_selector 'div[role="columnheader"][aria-colindex="2"]', text: 'Name'
      assert_selector 'div[role="columnheader"][aria-colindex="3"]', text: 'Status'
      assert_selector 'div[role="row"][aria-rowindex="2"] div[role="gridcell"][aria-colindex="3"]', text: 'Ready'
    end

    test 'virtual mode renders interactive cells with tabindex on descendants' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [{ id: 'S-301' }]
                    )) do |grid|
        grid.with_column('Actions') do |row|
          ActionController::Base.helpers.safe_join(
            [
              ActionController::Base.helpers.link_to("View #{row[:id]}", "/samples/#{row[:id]}"),
              ActionController::Base.helpers.button_tag("Edit #{row[:id]}", type: 'button')
            ],
            ' '
          )
        end
      end

      assert_selector(
        'div[role="gridcell"][tabindex="0"][data-pathogen--data-grid-has-interactive="true"]'
      )
      assert_selector 'div[role="gridcell"] a[tabindex="-1"]'
      assert_selector 'div[role="gridcell"] button[tabindex="-1"]'
    end

    test 'virtual mode renders viewport and spacer for scroll virtualization' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [
                        { id: 'S-001', name: 'Alpha' },
                        { id: 'S-002', name: 'Beta' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      # Body region has a viewport container and spacer for virtual scrolling
      assert_selector '.pvc-data-grid__viewport'
      assert_selector '.pvc-data-grid__spacer'
    end

    test 'virtual mode renders empty state when rows are blank' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: []
                    )) do |grid|
        grid.with_column('ID', key: :id)
        grid.with_empty_state { 'No rows' }
      end

      assert_selector '.pvc-data-grid__scroll', text: 'No rows'
      assert_no_selector 'div[role="grid"]'
    end

    test 'virtual mode with fill_container applies fill class' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      fill_container: true,
                      rows: [{ id: 'S-001' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
      end

      assert_selector '.pvc-data-grid.pvc-data-grid--fill.pvc-data-grid--virtual'
    end

    test 'virtual mode with empty rows and no empty_state slot renders default empty state' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: []
                    )) do |grid|
        grid.with_column('ID', key: :id)
      end

      assert_selector '.pvc-data-grid__empty-state-text',
                      text: 'No rows found. Try adjusting filters or refreshing the data.'
      assert_no_selector 'div[role="grid"]'
      assert_no_selector '.pvc-data-grid__viewport'
    end

    test 'virtual mode uses fixed pixel grid-template-columns from column widths' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      sticky_columns: 1,
                      rows: [{ id: 'S-001', name: 'Alpha' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector 'div[role="grid"][data-pvc-data-grid-column-widths="120.0,200.0"]'
      assert_selector 'div[data-pvc-data-grid-lane="pinned"][style*="grid-template-columns: 120.0px;"]'
      assert_selector 'div[data-pvc-data-grid-lane="center"][style*="grid-template-columns: 200.0px;"]'
    end

    [{ mode: :offset, total_count: 100 }, { mode: :cursor, next_cursor: 'next' }].each do |pagination|
      test "regular grid ignores #{pagination[:mode]} pagination when announcing its row count" do
        render_inline(Pathogen::DataGridComponent.new(
                        virtual: false,
                        virtual_pagination: pagination.merge(rows_url: '/rows'),
                        rows: [{ id: 'S-001' }, { id: 'S-002' }]
                      )) do |grid|
          grid.with_column('ID', key: :id)
        end

        assert_selector 'table[role="grid"][aria-rowcount="3"]'
        assert_no_selector '[data-pvc-data-grid-pagination-mode]'
        assert_no_selector '[data-pathogen--data-grid-target="paginationStatus"]'
      end
    end

    test 'virtual pagination exposes metadata attributes and total aria-rowcount' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      virtual_pagination: {
                        total_count: 5_000,
                        rows_url: '/demo/samples/rows.json'
                      },
                      rows: [{ id: 'S-001', name: 'Alpha' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector(
        'div[role="grid"]' \
        '[aria-rowcount="5001"]' \
        '[data-pvc-data-grid-total-count="5000"]' \
        '[data-pvc-data-grid-rows-url="/demo/samples/rows.json"]' \
        '[data-pvc-data-grid-page-size="20"]' \
        '[data-pvc-data-grid-row-offset="0"]'
      )
      assert_selector 'div[role="row"][data-pvc-data-grid-global-row-index="0"][aria-rowindex="2"]'
      assert_selector(
        '[data-pathogen--data-grid-target="paginationStatus"]' \
        '[data-loading-text="Loading more rows…"]' \
        '[data-fetch-error-text="Unable to load more rows. Try again."]'
      )
    end

    test 'virtual pagination exposes search parameters for page requests' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      virtual_pagination: {
                        total_count: 100,
                        rows_url: '/demo/samples/rows.json',
                        search_params: { status: %w[open closed], sort: 'name' }
                      },
                      rows: [{ id: 'S-001' }]
                    )) do |grid|
        grid.with_column('ID', key: :id)
      end

      grid = Nokogiri::HTML.fragment(rendered_content).at_css('div[role="grid"]')
      assert_equal(
        'status%5B%5D=open&status%5B%5D=closed&sort=name',
        grid['data-pvc-data-grid-search-params']
      )
    end

    test 'virtual pagination requires an explicit rows URL' do
      error = assert_raises(ArgumentError) do
        Pathogen::DataGridComponent.new(
          virtual: true,
          virtual_pagination: { total_count: 100 },
          rows: [{ id: 'S-001' }]
        )
      end

      assert_equal 'virtual_pagination requires rows_url', error.message
    end

    test 'virtual pagination renders the empty state for a zero total count' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      virtual_pagination: { total_count: 0, rows_url: '/samples/rows.json' },
                      rows: []
                    )) do |grid|
        grid.with_column('ID', key: :id)
      end

      assert_selector '.pvc-data-grid__empty-state-text'
      assert_no_selector '[role="grid"]'
    end

    test 'virtual pagination accepts integer strings for total counts' do
      grid = Pathogen::DataGridComponent.new(
        virtual: true,
        virtual_pagination: { total_count: '0', rows_url: '/samples/rows.json' },
        rows: []
      )

      assert_equal 0, grid.virtual_total_count
    end

    test 'virtual pagination rejects missing negative and malformed total counts' do
      [nil, -1, 'not-a-count', '3.5'].each do |total_count|
        assert_raises(ArgumentError) do
          Pathogen::DataGridComponent.new(
            virtual: true,
            virtual_pagination: { total_count: total_count, rows_url: '/samples/rows.json' },
            rows: []
          )
        end
      end
    end

    test 'virtual pagination with row offset keeps global indexes on seed rows' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      virtual_pagination: {
                        total_count: 5_000,
                        rows_url: '/demo/samples/rows.json',
                        page_size: 20,
                        row_offset: 20
                      },
                      rows: [{ id: 'S-021', name: 'Omega' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector 'div[role="row"][data-pvc-data-grid-global-row-index="20"][aria-rowindex="22"]'
      assert_selector(
        'div[role="gridcell"][data-pathogen--data-grid-row-index="21"][data-pathogen--data-grid-column-index="0"]'
      )
      assert_selector 'div[role="gridcell"][tabindex="0"][data-pathogen--data-grid-row-index="21"]'
    end

    test 'non-paginated virtual mode is unchanged when pagination metadata is absent' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [
                        { id: 'S-001', name: 'Alpha' },
                        { id: 'S-002', name: 'Beta' }
                      ]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: 120)
        grid.with_column('Name', key: :name, width: 200)
      end

      assert_selector 'div[role="grid"][aria-rowcount="3"]'
      assert_no_selector 'div[role="grid"][data-pvc-data-grid-total-count]'
      assert_no_selector 'div[role="grid"][data-pvc-data-grid-rows-url]'
      assert_selector 'div[role="row"][data-pvc-data-grid-global-row-index="0"]'
      assert_selector 'div[role="row"][data-pvc-data-grid-global-row-index="1"]'
    end

    test 'virtual pagination localizes loading-more and fetch-error status copy' do
      I18n.with_locale(:fr) do
        render_inline(Pathogen::DataGridComponent.new(
                        virtual: true,
                        virtual_pagination: {
                          total_count: 100,
                          rows_url: '/demo/samples/rows.json'
                        },
                        rows: [{ id: 'S-001', name: 'Alpha' }]
                      )) do |grid|
          grid.with_column('ID', key: :id, width: 120)
        end

        assert_selector(
          '[data-pathogen--data-grid-target="paginationStatus"]' \
          '[data-loading-text="Chargement de lignes supplémentaires…"]' \
          '[data-fetch-error-text="Impossible de charger d’autres lignes. Réessayez."]'
        )
      end
    end

    test 'virtual mode falls back to fixed pixel tracks for non-pixel widths' do
      render_inline(Pathogen::DataGridComponent.new(
                      virtual: true,
                      rows: [{ id: 'S-001', name: 'Alpha' }]
                    )) do |grid|
        grid.with_column('ID', key: :id, width: '10rem')
        grid.with_column('Name', key: :name)
      end

      assert_selector 'div[role="grid"][data-pvc-data-grid-column-widths="120,120"]'
      assert_selector 'div[data-pvc-data-grid-lane="center"][style*="grid-template-columns: 120px 120px;"]'
    end

    private

    def custom_cell_label(row)
      "Custom: #{row[:name]}"
    end
  end
end
