OMARCHY_SHELL ?= /usr/share/omarchy/shell
PLUGIN_ID     := audryus.audio
PLUGIN_DIR    := $(HOME)/.config/omarchy/plugins/$(PLUGIN_ID)

# Install: symlink this folder into the shell's plugin dir so edits reload live.
install:
	ln -sfn $(CURDIR) $(PLUGIN_DIR)

uninstall:
	rm -f $(PLUGIN_DIR)

# Dev-only symlinks so qs/the editor resolve "import qs.Commons" / "qs.Ui".
# Not committed (the plugin validator rejects symlinks); inside Omarchy the
# shell provides these imports itself.
links:
	ln -sfn $(OMARCHY_SHELL)/Commons Commons
	ln -sfn $(OMARCHY_SHELL)/Ui Ui
	mkdir -p qs
	ln -sfn $(OMARCHY_SHELL) qs/shell

unlinks:
	rm -f Commons Ui qs/shell
	rmdir qs 2>/dev/null || true

# Render the widget on a strip of bar with the current theme.
run: unlinks
	omarchy agent look plugin .

validate: unlinks
	omarchy plugin validate .

rescan:
	omarchy-shell shell rescanPlugins

restart:
	omarchy restart shell

.PHONY: install uninstall links unlinks run validate rescan restart
