# frozen_string_literal: true

module Pathogen
  module ViewComponents
    module Version
      MAJOR = 1
      MINOR = 1
      PATCH = 2

      STRING = [MAJOR, MINOR, PATCH].join('.').freeze
    end
  end
end
