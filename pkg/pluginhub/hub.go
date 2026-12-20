package pluginhub

import (
	"context"
	"sort"
	"sync"
	"time"

	"github.com/czm9919/delta-api/pkg/jsplugin"
)

// HookName is a lifecycle / business event other code can dispatch on the
// bus, in the style of the Zhijian Mofang IDC hook('after_order_create').
// Names are free-form; the bus routes them to every listener that
// registered for them, plus the enabled JS plugins that export an onHook.
type HookName = string

// hookEntry is one Go-side listener of a hook name.
type hookEntry struct {
	name     HookName
	listener func(name HookName, params map[string]any) any
}

// Hub is the hook bus. Dispatch records the call (log + history) and fans it
// out to registered listeners and to the enabled JS plugins of
// jsplugin.DefaultRegistry that export onHook. There is no JS onHook export
// in the current plugin set, so the JS leg is a bridge-in-waiting: it costs
// one HasExport check per enabled plugin.
type Hub struct {
	mu        sync.RWMutex
	listeners map[HookName][]hookEntry
	history   []HookInvocation
}

// HookInvocation is one dispatch record, for observability and tests.
type HookInvocation struct {
	Name      string         `json:"name"`
	Params    map[string]any `json:"params,omitempty"`
	Results   []any          `json:"results"`
	At        time.Time      `json:"at"`
	Listeners int            `json:"listeners"`
}

const maxHookHistory = 200

// DefaultHub is the process-wide bus.
var DefaultHub = NewHub()

func NewHub() *Hub {
	return &Hub{listeners: make(map[HookName][]hookEntry)}
}

// Register adds a listener for a hook name. Duplicate listeners for the same
// name are allowed; the bus does not deduplicate.
func (h *Hub) Register(name HookName, listener func(name HookName, params map[string]any) any) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.listeners[name] = append(h.listeners[name], hookEntry{name: name, listener: listener})
}

// hook lists the current listeners of name.
func (h *Hub) hook(name HookName) []hookEntry {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return append([]hookEntry(nil), h.listeners[name]...)
}

func (h *Hub) record(invocation HookInvocation) {
	h.mu.Lock()
	defer h.mu.Unlock()
	h.history = append(h.history, invocation)
	if len(h.history) > maxHookHistory {
		h.history = h.history[len(h.history)-maxHookHistory:]
	}
}

// Hook dispatches name to all listeners of the bus and to the enabled JS
// plugins that export onHook. Results keep dispatch order: Go listeners
// first, then JS plugins sorted by key. A listener panic or JS error is
// swallowed into a nil result — the bus never breaks its dispatcher.
func (h *Hub) Hook(name HookName, params map[string]any) []any {
	var results []any
	listeners := h.hook(name)
	for _, entry := range listeners {
		func() {
			defer func() {
				if recover() != nil {
					results = append(results, nil)
				}
			}()
			results = append(results, entry.listener(name, params))
		}()
	}

	jsResults := dispatchJSPlugins(name, params)
	results = append(results, jsResults...)

	h.record(HookInvocation{
		Name:      name,
		Params:    params,
		Results:   results,
		At:        time.Now(),
		Listeners: len(listeners),
	})
	return results
}

// dispatchJSPlugins fans a hook out to the enabled JS plugins of the
// jsplugin registry. A plugin opts in by exporting onHook(name, params).
// When no plugin exports it the loop is a cheap HasExport scan, so the bus
// stays safe to call on the hot path before any JS plugin exists.
func dispatchJSPlugins(name HookName, params map[string]any) []any {
	registry := jsplugin.DefaultRegistry
	var keys []string
	for key := range registry.OverridePlugins() {
		keys = append(keys, key)
	}
	sort.Strings(keys)

	var results []any
	for _, key := range keys {
		plugin, ok := registry.Get(key)
		if !ok || plugin.Engine == nil {
			continue
		}
		if !plugin.Engine.HasExport("onHook") {
			continue
		}
		result, err := plugin.Engine.Call(context.Background(), "onHook", name, params)
		if err != nil {
			results = append(results, nil)
			continue
		}
		results = append(results, result)
	}
	return results
}

// HookHistory returns the most recent dispatch records, newest last.
func (h *Hub) HookHistory() []HookInvocation {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return append([]HookInvocation(nil), h.history...)
}
