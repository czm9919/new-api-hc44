package controller

import (
	"strings"

	"github.com/czm9919/delta-api/common"
	"github.com/czm9919/delta-api/model"
	"github.com/czm9919/delta-api/pkg/pluginhub"
	"github.com/gin-gonic/gin"
)

// pluginRegistryEntry is one registry row as the console and the startup
// prefetch consume it. title and description travel as locale-keyed objects
// ({en, zh}); config is the stored JSON decoded into an object (null when
// unset); installed is true for every catalog domain - the compiled-in
// catalog is the loadable surface, and a stub bundle merely renders the
// placeholder page until the real package ships.
type pluginRegistryEntry struct {
	Domain      string            `json:"domain"`
	Title       map[string]string `json:"title"`
	Description map[string]string `json:"description"`
	Author      string            `json:"author"`
	Version     string            `json:"version"`
	Enabled     bool              `json:"enabled"`
	Installed   bool              `json:"installed"`
	Config      map[string]any    `json:"config"`
}

// GetPluginRegistry lists the frontend domain plugin registry for the web
// console and for use-plugin-module's startup prefetch: the data field is
// the flat entry array the frontend stores as-is.
func GetPluginRegistry(c *gin.Context) {
	records, err := model.ListPluginRecords()
	if err != nil {
		common.ApiError(c, err)
		return
	}
	entries := make([]pluginRegistryEntry, 0, len(records))
	for _, record := range records {
		entry := pluginRegistryEntry{
			Domain:      record.Domain,
			Title:       map[string]string{"en": record.Title, "zh": record.TitleZh},
			Description: map[string]string{},
			Author:      record.Author,
			Version:     record.Version,
			Enabled:     record.Enabled,
			Installed:   pluginhub.IsKnownDomain(record.Domain),
		}
		if record.Description != "" {
			entry.Description = map[string]string{"en": record.Description, "zh": record.Description}
		}
		if config := strings.TrimSpace(string(record.Config)); config != "" {
			var decoded map[string]any
			if common.Unmarshal([]byte(config), &decoded) == nil {
				entry.Config = decoded
			}
		}
		entries = append(entries, entry)
	}
	common.ApiSuccessT(c, "", entries)
}

// SetPluginRegistryStatus enables or disables one frontend domain plugin. A
// disabled domain stays disabled even when the plugin bundle is present: the
// web console prefetches this registry at startup and use-plugin-module
// resolves disabled domains to null, which renders the not-installed
// placeholder.
func SetPluginRegistryStatus(c *gin.Context) {
	domain := c.Param("domain")
	if !pluginhub.IsKnownDomain(domain) {
		common.ApiErrorT(c, "plugin domain \"{{domain}}\" is not in the registry", map[string]any{"domain": domain})
		return
	}
	var request struct {
		Enabled *bool `json:"enabled" binding:"required"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	if err := model.SetPluginRecordEnabled(domain, *request.Enabled); err != nil {
		common.ApiError(c, err)
		return
	}
	record, err := model.GetPluginRecord(domain)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "", record)
}

// SetPluginRegistryConfig stores the config object of one frontend domain
// plugin as-is JSON. There is no schema validation yet: the payload the
// console sends is what the domain's plugin code later reads.
func SetPluginRegistryConfig(c *gin.Context) {
	domain := c.Param("domain")
	if !pluginhub.IsKnownDomain(domain) {
		common.ApiErrorT(c, "plugin domain \"{{domain}}\" is not in the registry", map[string]any{"domain": domain})
		return
	}
	var request struct {
		Config map[string]any `json:"config" binding:"required"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	encoded, err := common.Marshal(request.Config)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	if err := model.SetPluginRecordConfig(domain, string(encoded)); err != nil {
		common.ApiError(c, err)
		return
	}
	record, err := model.GetPluginRecord(domain)
	if err != nil {
		common.ApiError(c, err)
		return
	}
	common.ApiSuccessT(c, "", record)
}

// DispatchPluginHook is the admin-facing fire of the hook bus, useful for
// wiring lifecycle events from the console or tests.
func DispatchPluginHook(c *gin.Context) {
	var request struct {
		Name   string         `json:"name" binding:"required"`
		Params map[string]any `json:"params"`
	}
	if err := c.ShouldBindJSON(&request); err != nil {
		common.ApiErrorMsg(c, err.Error())
		return
	}
	results := pluginhub.DefaultHub.Hook(request.Name, request.Params)
	common.ApiSuccessT(c, "", gin.H{
		"name":    request.Name,
		"results": results,
	})
}
