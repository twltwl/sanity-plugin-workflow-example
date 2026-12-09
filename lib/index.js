import { UserAvatar, defineField, definePlugin, defineType, isObjectInputProps, useClient, useCurrentUser, useFormValue, useSchema, useWorkspace } from "sanity";
import { AddIcon, ArrowLeftIcon, ArrowRightIcon, CheckmarkCircleIcon, CheckmarkIcon, CircleIcon, DragHandleIcon, EarthAmericasIcon, EditIcon, ErrorOutlineIcon, InfoOutlineIcon, PublishIcon, ResetIcon, SplitVerticalIcon, UserIcon, UsersIcon, WarningOutlineIcon } from "@sanity/icons";
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Badge, Box, Button, Card, Container, Flex, Grid, Menu, MenuButton, MenuItem, Popover, Spinner, Stack, Text, Tooltip, useClickOutside, useTheme, useToast } from "@sanity/ui";
import { Feedback, UserSelectMenu, useListeningQuery } from "sanity-plugin-utils";
import { Fragment, jsx, jsxs } from "react/jsx-runtime";
import { LexoRank } from "lexorank";
import { Preview, useValidationStatus } from "sanity/_dangerously_use_private_internals_that_do_not_follow_semver/lazy";
import { useRouter } from "sanity/router";
import { DragDropContext, Draggable, Droppable } from "@hello-pangea/dnd";
import groq from "groq";
import { TextWithTone, useRelativeTime } from "sanity/_dangerously_use_private_internals_that_do_not_follow_semver";
import { useVirtualizer } from "@tanstack/react-virtual";
import styled, { css } from "styled-components";
import { AnimatePresence, motion } from "framer-motion";
function defineStates(states) {
	return states;
}
const API_VERSION = "2023-01-01", DEFAULT_CONFIG = {
	schemaTypes: [],
	states: defineStates([
		{
			id: "inReview",
			title: "In review",
			color: "primary",
			roles: ["editor", "administrator"],
			transitions: ["changesRequested", "approved"]
		},
		{
			id: "changesRequested",
			title: "Changes requested",
			color: "warning",
			roles: ["editor", "administrator"],
			transitions: ["approved"]
		},
		{
			id: "approved",
			title: "Approved",
			color: "success",
			roles: ["administrator"],
			transitions: ["changesRequested"],
			requireAssignment: !0
		}
	]),
	filters: () => void 0
};
function UserAssignment(props) {
	let { assignees, userList, documentId } = props, client = useClient({ apiVersion: API_VERSION }), toast = useToast(), addAssignee = React.useCallback((userId) => {
		let user = userList.find((u) => u.id === userId);
		return !userId || !user ? toast.push({
			status: "error",
			title: "Could not find User"
		}) : client.patch(`workflow-metadata.${documentId}`).setIfMissing({ assignees: [] }).insert("after", "assignees[-1]", [userId]).commit().then(() => toast.push({
			title: `Added ${user.displayName} to assignees`,
			status: "success"
		})).catch((err) => (console.error(err), toast.push({
			title: "Failed to add assignee",
			description: userId,
			status: "error"
		})));
	}, [
		documentId,
		client,
		toast,
		userList
	]), removeAssignee = React.useCallback((userId) => {
		let user = userList.find((u) => u.id === userId);
		return !userId || !user ? toast.push({
			status: "error",
			title: "Could not find User"
		}) : client.patch(`workflow-metadata.${documentId}`).unset([`assignees[@ == "${userId}"]`]).commit().then(() => toast.push({
			title: `Removed ${user.displayName} from assignees`,
			status: "success"
		})).catch((err) => (console.error(err), toast.push({
			title: "Failed to remove assignee",
			description: documentId,
			status: "error"
		})));
	}, [
		client,
		toast,
		documentId,
		userList
	]), clearAssignees = React.useCallback(() => client.patch(`workflow-metadata.${documentId}`).unset(["assignees"]).commit().then(() => toast.push({
		title: "Cleared assignees",
		status: "success"
	})).catch((err) => (console.error(err), toast.push({
		title: "Failed to clear assignees",
		description: documentId,
		status: "error"
	}))), [
		client,
		toast,
		documentId
	]);
	return /* @__PURE__ */ jsx(UserSelectMenu, {
		style: { maxHeight: 300 },
		value: assignees || [],
		userList,
		onAdd: addAssignee,
		onClear: clearAssignees,
		onRemove: removeAssignee
	});
}
/**
* Takes the published ID of documents and return the metadata for those documents.
*
* @param ids Source document published IDs
*/
function useWorkflowMetadata(ids) {
	let { data: rawData, loading, error } = useListeningQuery("*[_type == \"workflow.metadata\" && documentId in $ids]{\n      _id,\n      _type,\n      _rev,\n      assignees,\n      documentId,\n      state,\n      orderRank\n    }", {
		params: { ids },
		options: { apiVersion: API_VERSION }
	});
	return {
		data: useMemo(() => !rawData || rawData.length === 0 ? {} : rawData.reduce((acc, cur) => ({
			...acc,
			[cur.documentId]: cur
		}), {}), [rawData]),
		loading,
		error
	};
}
const WorkflowContext = createContext({
	data: {},
	loading: !1,
	error: !1,
	ids: [],
	addId: () => null,
	removeId: () => null,
	...DEFAULT_CONFIG
});
function useWorkflowContext(id) {
	let current = useContext(WorkflowContext);
	return {
		...current,
		metadata: id ? current.data[id] : null
	};
}
/**
* This Provider wraps the Studio and provides the workflow context to document actions and badges.
* This is so individual actions and badges do not need to all register their own listeners.
* Instead, each document "signals" its ID up to the provider, which then registers a single listener
* This is performed inside of a component loaded at the root level of the Document Form
*/
function WorkflowProvider(props) {
	let [ids, setIds] = useState([]), addId = useCallback((id) => setIds((current) => current.includes(id) ? current : [...current, id]), []), removeId = useCallback((id) => setIds((current) => current.filter((i) => i !== id)), []), { data, loading, error } = useWorkflowMetadata(ids);
	return /* @__PURE__ */ jsx(WorkflowContext.Provider, {
		value: {
			data,
			loading,
			error,
			ids,
			addId,
			removeId,
			states: props.workflow.states,
			schemaTypes: props.workflow.schemaTypes,
			filters: props.workflow.filters
		},
		children: props.renderDefault(props)
	});
}
function chunkArray(array, size) {
	let chunks = [];
	for (let i = 0; i < array.length; i += size) chunks.push(array.slice(i, i + size));
	return chunks;
}
function useProjectUsers({ apiVersion }) {
	let { currentUser } = useWorkspace(), client = useClient({ apiVersion: apiVersion ?? "2023-01-01" }), [users, setUsers] = useState([]);
	return useEffect(() => {
		let { projectId } = client.config();
		async function getUsersWithRoles() {
			try {
				let aclData = await client.request({ url: `/projects/${projectId}/acl` }), userIdChunks = chunkArray(aclData.filter((user) => user.roles.length !== 1 || user.roles[0].name !== "viewer").map((user) => user.projectUserId), 200), usersData = [];
				for (let chunk of userIdChunks) {
					let chunkedUserIds = chunk.join(","), response = await client.request({ url: `/projects/${projectId}/users/${chunkedUserIds}` });
					usersData = [...usersData, ...response];
				}
				let usersWithRoles = usersData.map((user) => {
					let userRoles = aclData.find((aclUser) => aclUser.projectUserId === user.id)?.roles || [];
					return {
						...user,
						isCurrentUser: user.id === currentUser?.id,
						roles: userRoles
					};
				});
				setUsers(usersWithRoles);
			} catch (err) {
				console.error("Failed to fetch users:", err);
			}
		}
		users.length || getUsersWithRoles();
	}, [
		client,
		currentUser?.id,
		users.length
	]), users;
}
function AssignWorkflow(props) {
	let { id } = props, { metadata, loading, error } = useWorkflowContext(id), [isDialogOpen, setDialogOpen] = useState(!1), userList = useProjectUsers({ apiVersion: API_VERSION });
	return error && console.error(error), metadata ? {
		icon: UsersIcon,
		type: "dialog",
		disabled: !metadata || loading || error,
		label: "Assign",
		title: metadata ? null : "Document is not in Workflow",
		dialog: isDialogOpen && {
			type: "popover",
			onClose: () => {
				setDialogOpen(!1);
			},
			content: /* @__PURE__ */ jsx(UserAssignment, {
				userList,
				assignees: metadata?.assignees?.length > 0 ? metadata.assignees : [],
				documentId: id
			})
		},
		onHandle: () => {
			setDialogOpen(!0);
		}
	} : null;
}
function BeginWorkflow(props) {
	let { id, draft } = props, { metadata, loading, error, states } = useWorkflowContext(id), client = useClient({ apiVersion: API_VERSION }), toast = useToast(), [beginning, setBeginning] = useState(!1), [complete, setComplete] = useState(!1);
	error && console.error(error);
	let handle = useCallback(async () => {
		setBeginning(!0);
		let lowestOrderFirstState = await client.fetch("*[_type == \"workflow.metadata\" && state == $state]|order(orderRank)[0].orderRank", { state: states[0].id });
		client.createIfNotExists({
			_id: `workflow-metadata.${id}`,
			_type: "workflow.metadata",
			documentId: id,
			state: states[0].id,
			orderRank: lowestOrderFirstState ? LexoRank.parse(lowestOrderFirstState).genNext().toString() : LexoRank.min().toString(),
			locale: draft?.locale
		}).then(() => {
			toast.push({
				status: "success",
				title: "Workflow started",
				description: `Document is now "${states[0].title}"`
			}), setBeginning(!1), setComplete(!0);
		});
	}, [
		id,
		states,
		client,
		toast,
		draft
	]);
	return !draft || complete || metadata ? null : {
		icon: SplitVerticalIcon,
		type: "dialog",
		disabled: metadata || loading || error || beginning || complete,
		label: beginning ? "Beginning..." : "Begin Workflow",
		onHandle: () => {
			handle();
		}
	};
}
function CompleteWorkflow(props) {
	let { id } = props, { metadata, loading, error, states } = useWorkflowContext(id), client = useClient({ apiVersion: API_VERSION });
	error && console.error(error);
	let handle = useCallback(() => {
		client.delete(`workflow-metadata.${id}`);
	}, [id, client]);
	if (!metadata) return null;
	let isLastState = states.find((s) => s.id === metadata.state)?.id === states[states.length - 1].id;
	return {
		icon: CheckmarkIcon,
		type: "dialog",
		disabled: loading || error || !isLastState,
		label: "Complete Workflow",
		title: isLastState ? "Removes the document from the Workflow process" : "Cannot remove from workflow until in the last state",
		onHandle: () => {
			handle();
		},
		color: "positive"
	};
}
function arraysContainMatchingString(one, two) {
	return one.some((item) => two.includes(item));
}
function UpdateWorkflow(props, actionState) {
	let { id, type, draft, published, version } = props, user = useCurrentUser(), client = useClient({ apiVersion: API_VERSION }), toast = useToast(), currentUser = useCurrentUser(), { metadata, loading, error, states } = useWorkflowContext(id), currentState = states.find((s) => s.id === metadata?.state), { assignees = [] } = metadata ?? {}, { validation, isValidating } = useValidationStatus((version ?? draft ?? published)?._id ?? id, type, { listener: "document" }), hasValidationErrors = currentState?.requireValidation && !isValidating && validation?.length > 0 && validation.find((v) => v.level === "error");
	error && console.error(error);
	let onHandle = (documentId, newState) => {
		client.patch(`workflow-metadata.${documentId}`).set({ state: newState.id }).commit().then(() => {
			props.onComplete(), toast.push({
				status: "success",
				title: `Document state now "${newState.title}"`
			});
		}).catch((err) => {
			props.onComplete(), console.error(err), toast.push({
				status: "error",
				title: "Document state update failed"
			});
		});
	};
	if (!metadata || currentState && currentState.id === actionState.id) return null;
	let currentStateIndex = states.findIndex((s) => s.id === currentState?.id), direction = states.findIndex((s) => s.id === actionState.id) > currentStateIndex ? "promote" : "demote", DirectionIcon = direction === "promote" ? ArrowRightIcon : ArrowLeftIcon, directionLabel = direction === "promote" ? "Promote" : "Demote", userRoleCanUpdateState = user?.roles?.length && actionState?.roles?.length ? arraysContainMatchingString(user.roles.map((r) => r.name), actionState.roles) : actionState?.roles?.length !== 0, actionStateIsAValidTransition = currentState?.id && currentState?.transitions?.length ? currentState.transitions.includes(actionState.id) : !0, userAssignmentCanUpdateState = !actionState.requireAssignment || currentUser && assignees?.length && assignees.includes(currentUser.id), title = `${directionLabel} State to "${actionState.title}"`;
	return userRoleCanUpdateState ? actionStateIsAValidTransition ? userAssignmentCanUpdateState ? currentState?.requireValidation && isValidating ? title = `Document is validating, cannot ${directionLabel} State to "${actionState.title}"` : hasValidationErrors && (title = `Document has validation errors, cannot ${directionLabel} State to "${actionState.title}"`) : title = `You must be assigned to the document to ${directionLabel} State to "${actionState.title}"` : title = `You cannot ${directionLabel} State to "${actionState.title}" from "${currentState?.title}"` : title = `Your User role cannot ${directionLabel} State to "${actionState.title}"`, {
		icon: DirectionIcon,
		disabled: loading || error || currentState?.requireValidation && isValidating || hasValidationErrors || !currentState || !userRoleCanUpdateState || !actionStateIsAValidTransition || !userAssignmentCanUpdateState,
		title,
		label: actionState.title,
		onHandle: () => onHandle(id, actionState)
	};
}
function AssigneesBadge(documentId, currentUser) {
	let { metadata, loading, error } = useWorkflowContext(documentId), userList = useProjectUsers({ apiVersion: API_VERSION });
	if (loading || error || !metadata) return error && console.error(error), null;
	if (!metadata?.assignees?.length) return { label: "Unassigned" };
	let { assignees } = metadata ?? [], hasMe = currentUser ? assignees.some((assignee) => assignee === currentUser.id) : !1, assigneesCount = hasMe ? assignees.length - 1 : assignees.length, title = userList.filter((user) => assignees.includes(user.id)).map((user) => user.displayName).join(", "), label;
	return label = hasMe && assigneesCount === 0 ? "Assigned to Me" : hasMe && assigneesCount > 0 ? `Me and ${assigneesCount} ${assigneesCount === 1 ? "other" : "others"}` : `${assigneesCount} assigned`, {
		label,
		title,
		color: "primary"
	};
}
function StateBadge(documentId) {
	let { metadata, loading, error, states } = useWorkflowContext(documentId), state = states.find((s) => s.id === metadata?.state);
	return loading || error ? (error && console.error(error), null) : state ? {
		label: state.title,
		color: state?.color
	} : null;
}
function WorkflowSignal(props) {
	let documentId = props?.value?._id ? props.value._id.replace("drafts.", "") : null, { addId, removeId } = useWorkflowContext();
	return useEffect(() => (documentId && addId(documentId), () => {
		documentId && removeId(documentId);
	}), [
		documentId,
		addId,
		removeId
	]), props.renderDefault(props);
}
function EditButton(props) {
	let { id, type, disabled = !1 } = props, { navigateIntent } = useRouter();
	return /* @__PURE__ */ jsx(Button, {
		onClick: () => navigateIntent("edit", {
			id,
			type
		}),
		mode: "ghost",
		fontSize: 1,
		padding: 2,
		tabIndex: -1,
		icon: EditIcon,
		text: "Edit",
		disabled
	});
}
function Field(props) {
	let schema = useSchema(), { data, loading, error } = useListeningQuery("*[_id in [$id, $draftId]]|order(_updatedAt)[0]", { params: {
		id: String(props.value),
		draftId: `drafts.${String(props.value)}`
	} });
	if (loading) return /* @__PURE__ */ jsx(Spinner, {});
	let schemaType = schema.get(data?._type ?? "");
	return error || !data?._type || !schemaType ? /* @__PURE__ */ jsx(Feedback, {
		tone: "critical",
		title: "Error with query"
	}) : /* @__PURE__ */ jsx(Card, {
		border: !0,
		padding: 2,
		children: /* @__PURE__ */ jsxs(Flex, {
			align: "center",
			justify: "space-between",
			gap: 2,
			children: [/* @__PURE__ */ jsx(Preview, {
				layout: "default",
				value: data,
				schemaType
			}), /* @__PURE__ */ jsx(EditButton, {
				id: data._id,
				type: data._type
			})]
		})
	});
}
const UserAssignmentInput = (props) => {
	let documentId = useFormValue(["documentId"]), userList = useProjectUsers({ apiVersion: API_VERSION }), stringValue = Array.isArray(props?.value) && props?.value?.length ? props.value.map((item) => String(item)) : [];
	return /* @__PURE__ */ jsx(Card, {
		border: !0,
		padding: 1,
		children: /* @__PURE__ */ jsx(UserAssignment, {
			userList,
			assignees: stringValue,
			documentId: String(documentId)
		})
	});
};
function initialRank(lastRankValue = "") {
	return (lastRankValue && typeof lastRankValue == "string" ? LexoRank.parse(lastRankValue) : LexoRank.min()).genNext().genNext().value;
}
var workflow_metadata_default = (states) => defineType({
	type: "document",
	name: "workflow.metadata",
	title: "Workflow metadata",
	liveEdit: !0,
	fields: [
		defineField({
			name: "state",
			description: "The current \"State\" of the document. Field is read only as changing it would not fire the state's \"operation\" setting. These are fired in the Document Actions and in the custom Tool.",
			readOnly: !0,
			type: "string",
			options: {
				list: states.length ? states.map((state) => ({
					value: state.id,
					title: state.title
				})) : [],
				layout: "radio"
			}
		}),
		defineField({
			name: "documentId",
			title: "Document ID",
			description: "Used to help identify the target document that this metadata is tracking state for.",
			type: "string",
			readOnly: !0,
			components: { input: Field }
		}),
		defineField({
			name: "orderRank",
			description: "Used to maintain order position of cards in the Tool.",
			type: "string",
			readOnly: !0,
			initialValue: async (p, { getClient }) => initialRank(await getClient({ apiVersion: API_VERSION }).fetch("*[_type == $type]|order(@[$order] desc)[0][$order]", {
				order: "orderRank",
				type: "workflow.metadata"
			}))
		}),
		defineField({
			type: "array",
			name: "assignees",
			of: [{ type: "string" }],
			components: { input: UserAssignmentInput }
		})
	]
});
function filterItemsAndSort(items, stateId, selectedUsers = [], selectedSchemaTypes = []) {
	return items.filter((item) => item?._id).filter((item) => item?._metadata?.state === stateId).filter((item) => selectedUsers.length && item._metadata?.assignees?.length ? item._metadata?.assignees.some((assignee) => selectedUsers.includes(assignee)) : !selectedUsers.length).filter((item) => selectedSchemaTypes ? selectedSchemaTypes.length ? selectedSchemaTypes.includes(item._type) : !1 : !0).sort((a, b) => {
		let aOrderRank = a._metadata?.orderRank || "0", bOrderRank = b._metadata?.orderRank || "0";
		return aOrderRank.localeCompare(bOrderRank);
	});
}
function useWorkflowDocuments(schemaTypes, filterOptions) {
	let toast = useToast(), client = useClient({ apiVersion: API_VERSION }), localeFilter = filterOptions?.locales?.length ? filterOptions.locales : [], QUERY = groq`*[_type == "workflow.metadata" && (!defined($localeFilter) || count($localeFilter) == 0 || locale in $localeFilter)]|order(orderRank){
    "_metadata": {
      _rev,
      assignees,
      documentId,
      state,
      orderRank,
      "draftDocumentId": "drafts." + documentId,
    }
  }{
    ...,
    ...(
      *[_id == ^._metadata.documentId || _id == ^._metadata.draftDocumentId]|order(_updatedAt)[0]{ 
        _id, 
        _type, 
        _rev, 
        _updatedAt 
      }
    )
  }`, { data, loading, error } = useListeningQuery(QUERY, {
		params: {
			schemaTypes,
			localeFilter
		},
		initialValue: []
	}), [localDocuments, setLocalDocuments] = React.useState([]);
	React.useEffect(() => {
		data && setLocalDocuments(data);
	}, [data]);
	let move = React.useCallback(async (draggedId, destination, states, newOrder) => {
		let currentLocalData = localDocuments, newLocalDocuments = localDocuments.map((item) => item?._metadata?.documentId === draggedId ? {
			...item,
			_metadata: {
				...item._metadata,
				state: destination.droppableId,
				orderRank: newOrder,
				optimistic: !0
			}
		} : item);
		setLocalDocuments(newLocalDocuments);
		let newStateId = destination.droppableId, newState = states.find((s) => s.id === newStateId), document = localDocuments.find((d) => d?._metadata?.documentId === draggedId);
		if (!newState?.id) return toast.push({
			title: `Could not find target state ${newStateId}`,
			status: "error"
		}), null;
		if (!document) return toast.push({
			title: "Could not find dragged document in data",
			status: "error"
		}), null;
		let { _id, _type } = document, { documentId, _rev } = document._metadata || {};
		return await client.patch(`workflow-metadata.${documentId}`).ifRevisionId(_rev).set({
			state: newStateId,
			orderRank: newOrder
		}).commit().then((res) => (toast.push({
			title: newState.id === document._metadata.state ? `Reordered in "${newState?.title ?? newStateId}"` : `Moved to "${newState?.title ?? newStateId}"`,
			status: "success"
		}), res)).catch((err) => (setLocalDocuments(currentLocalData), toast.push({
			title: `Failed to move to "${newState?.title ?? newStateId}"`,
			description: err.message,
			status: "error"
		}), null)), {
			_id,
			_type,
			documentId,
			state: newState
		};
	}, [
		client,
		toast,
		localDocuments
	]);
	return {
		workflowData: {
			data: localDocuments,
			loading,
			error
		},
		operations: { move }
	};
}
function AvatarGroup(props) {
	let currentUser = useCurrentUser(), { users, max = 4 } = props, len = users?.length, { me, visibleUsers } = React.useMemo(() => ({
		me: currentUser?.id ? users.find((u) => u.id === currentUser.id) : void 0,
		visibleUsers: users.filter((u) => u.id !== currentUser?.id).slice(0, max - 1)
	}), [
		users,
		max,
		currentUser
	]);
	return users?.length ? /* @__PURE__ */ jsxs(Flex, {
		align: "center",
		gap: 1,
		children: [
			me ? /* @__PURE__ */ jsx(UserAvatar, { user: me }) : null,
			visibleUsers.map((user) => /* @__PURE__ */ jsx(Box, {
				style: { marginRight: -8 },
				children: /* @__PURE__ */ jsx(UserAvatar, { user })
			}, user.id)),
			len > max && /* @__PURE__ */ jsx(Box, {
				paddingLeft: 2,
				children: /* @__PURE__ */ jsxs(Text, {
					size: 1,
					children: ["+", len - max]
				})
			})
		]
	}) : null;
}
function UserDisplay(props) {
	let { assignees, userList, documentId, disabled = !1 } = props, [button] = React.useState(null), [popover, setPopover] = React.useState(null), [isOpen, setIsOpen] = React.useState(!1), close = React.useCallback(() => setIsOpen(!1), []), open = React.useCallback(() => setIsOpen(!0), []);
	return useClickOutside(close, [button, popover]), /* @__PURE__ */ jsx(Popover, {
		ref: setPopover,
		content: /* @__PURE__ */ jsx(UserAssignment, {
			userList,
			assignees,
			documentId
		}),
		portal: !0,
		open: isOpen,
		children: !assignees || assignees.length === 0 ? /* @__PURE__ */ jsx(Button, {
			onClick: open,
			fontSize: 1,
			padding: 2,
			tabIndex: -1,
			icon: AddIcon,
			text: "Assign",
			tone: "positive",
			mode: "ghost",
			disabled
		}) : /* @__PURE__ */ jsx(Grid, { children: /* @__PURE__ */ jsx(Button, {
			onClick: open,
			padding: 0,
			mode: "bleed",
			disabled,
			children: /* @__PURE__ */ jsx(AvatarGroup, { users: userList.filter((u) => assignees.includes(u.id)) })
		}) })
	});
}
async function moveDraftToPublished(client, publishedId, toast) {
	let draftId = `drafts.${publishedId}`;
	try {
		let draftDoc = await client.getDocument(draftId);
		if (!draftDoc) {
			toast.push({
				status: "error",
				title: `No draft document found with _id:', ${draftId}`
			});
			return;
		}
		await client.createOrReplace({
			...draftDoc,
			_id: publishedId
		}), toast.push({
			status: "success",
			title: `Document published successfully with _id:', ${publishedId}`
		}), await client.delete(draftId), toast.push({
			status: "success",
			title: `Draft document deleted successfully::', ${draftId}`
		});
	} catch (error) {
		console.error("Error publishing the document:", error);
	}
}
function CompleteButton(props) {
	let { documentId, disabled = !1 } = props, client = useClient({ apiVersion: API_VERSION }), toast = useToast(), handleComplete = React.useCallback((event) => {
		let id = event.currentTarget.value;
		id && (moveDraftToPublished(client, id, toast), client.delete(`workflow-metadata.${id}`).then(() => {
			toast.push({
				status: "success",
				title: "Workflow completed"
			});
		}).catch(() => {
			toast.push({
				status: "error",
				title: "Could not complete Workflow"
			});
		}));
	}, [client, toast]);
	return /* @__PURE__ */ jsx(Tooltip, {
		portal: !0,
		content: /* @__PURE__ */ jsx(Box, {
			padding: 2,
			children: /* @__PURE__ */ jsx(Text, {
				size: 1,
				children: "Remove this document from Workflow"
			})
		}),
		children: /* @__PURE__ */ jsx(Button, {
			value: documentId,
			onClick: handleComplete,
			text: "Complete",
			icon: CheckmarkIcon,
			tone: "positive",
			mode: "ghost",
			fontSize: 1,
			padding: 2,
			tabIndex: -1,
			disabled
		})
	});
}
function TimeAgo({ time }) {
	let timeAgo = useRelativeTime(time);
	return /* @__PURE__ */ jsxs("span", {
		title: timeAgo,
		children: [timeAgo, " ago"]
	});
}
function DraftStatus(props) {
	let { document } = props, updatedAt = document && "_updatedAt" in document && document._updatedAt;
	return /* @__PURE__ */ jsx(Tooltip, {
		portal: !0,
		content: /* @__PURE__ */ jsx(Box, {
			padding: 2,
			children: /* @__PURE__ */ jsx(Text, {
				size: 1,
				children: document ? /* @__PURE__ */ jsxs(Fragment, { children: ["Edited ", updatedAt && /* @__PURE__ */ jsx(TimeAgo, { time: updatedAt })] }) : /* @__PURE__ */ jsx(Fragment, { children: "No unpublished edits" })
			})
		}),
		children: /* @__PURE__ */ jsx(TextWithTone, {
			tone: "caution",
			dimmed: !document,
			muted: !document,
			size: 1,
			children: /* @__PURE__ */ jsx(EditIcon, {})
		})
	});
}
function PublishedStatus(props) {
	let { document } = props, updatedAt = document && "_updatedAt" in document && document._updatedAt;
	return /* @__PURE__ */ jsx(Tooltip, {
		portal: !0,
		content: /* @__PURE__ */ jsx(Box, {
			padding: 2,
			children: /* @__PURE__ */ jsx(Text, {
				size: 1,
				children: document ? /* @__PURE__ */ jsxs(Fragment, { children: ["Published ", updatedAt && /* @__PURE__ */ jsx(TimeAgo, { time: updatedAt })] }) : /* @__PURE__ */ jsx(Fragment, { children: "Not published" })
			})
		}),
		children: /* @__PURE__ */ jsx(TextWithTone, {
			tone: "positive",
			dimmed: !document,
			muted: !document,
			size: 1,
			children: /* @__PURE__ */ jsx(PublishIcon, {})
		})
	});
}
function Validate(props) {
	let { documentId, type, onChange } = props, { isValidating, validation = [] } = useValidationStatus(documentId, type);
	return useEffect(() => {
		onChange({
			isValidating,
			validation
		});
	}, [
		onChange,
		isValidating,
		validation
	]), null;
}
function ValidationStatus(props) {
	let { validation = [] } = props;
	if (!validation.length) return null;
	let hasError = validation.some((item) => item.level === "error");
	return /* @__PURE__ */ jsx(Tooltip, {
		portal: !0,
		content: /* @__PURE__ */ jsx(Box, {
			padding: 2,
			children: /* @__PURE__ */ jsx(Text, {
				size: 1,
				children: validation.length === 1 ? "1 validation issue" : `${validation.length} validation issues`
			})
		}),
		children: /* @__PURE__ */ jsx(TextWithTone, {
			tone: hasError ? "critical" : "caution",
			size: 1,
			children: jsx(hasError ? ErrorOutlineIcon : WarningOutlineIcon, {})
		})
	});
}
function DocumentCard(props) {
	let { isDragDisabled, isPatching, userRoleCanDrop, isDragging, item, states, toggleInvalidDocumentId, userList } = props, { assignees = [], documentId } = item._metadata ?? {}, schema = useSchema(), state = states.find((s) => s.id === item._metadata?.state), isDarkMode = useTheme().sanity.color.dark, defaultCardTone = isDarkMode ? "transparent" : "default", [optimisticValidation, setOptimisticValidation] = useState({
		isValidating: state?.requireValidation ?? !1,
		validation: []
	}), { isValidating, validation } = optimisticValidation, handleValidation = useCallback((updates) => {
		setOptimisticValidation(updates);
	}, []), cardTone = useMemo(() => {
		let tone = defaultCardTone;
		return userRoleCanDrop ? (documentId && (isPatching && (tone = isDarkMode ? "default" : "transparent"), isDragging && (tone = "positive"), state?.requireValidation && !isValidating && validation.length > 0 && (tone = validation.some((v) => v.level === "error") ? "critical" : "caution")), tone) : isDarkMode ? "default" : "transparent";
	}, [
		defaultCardTone,
		userRoleCanDrop,
		isPatching,
		isDarkMode,
		documentId,
		isDragging,
		isValidating,
		validation,
		state?.requireValidation
	]);
	useEffect(() => {
		!isValidating && validation.length > 0 && validation.some((v) => v.level === "error") ? toggleInvalidDocumentId(documentId, "ADD") : toggleInvalidDocumentId(documentId, "REMOVE");
	}, [
		documentId,
		isValidating,
		toggleInvalidDocumentId,
		validation
	]);
	let hasError = useMemo(() => !isValidating && validation.some((v) => v.level === "error"), [isValidating, validation]), isLastState = useMemo(() => states[states.length - 1].id === item._metadata?.state, [states, item._metadata.state]);
	return /* @__PURE__ */ jsxs(Fragment, { children: [state?.requireValidation ? /* @__PURE__ */ jsx(Validate, {
		documentId: item._id,
		type: item._type,
		onChange: handleValidation
	}) : null, /* @__PURE__ */ jsx(Box, {
		paddingBottom: 3,
		paddingX: 3,
		children: /* @__PURE__ */ jsx(Card, {
			radius: 2,
			shadow: isDragging ? 3 : 1,
			tone: cardTone,
			children: /* @__PURE__ */ jsxs(Stack, { children: [/* @__PURE__ */ jsx(Card, {
				borderBottom: !0,
				radius: 2,
				paddingRight: 2,
				tone: cardTone,
				style: { pointerEvents: "none" },
				children: /* @__PURE__ */ jsxs(Flex, {
					align: "center",
					justify: "space-between",
					gap: 1,
					children: [/* @__PURE__ */ jsx(Box, {
						flex: 1,
						children: /* @__PURE__ */ jsx(Preview, {
							layout: "default",
							skipVisibilityCheck: !0,
							value: item,
							schemaType: schema.get(item._type)
						})
					}), /* @__PURE__ */ jsx(Box, {
						style: { flexShrink: 0 },
						children: hasError || isDragDisabled || isPatching ? null : /* @__PURE__ */ jsx(DragHandleIcon, {})
					})]
				})
			}), /* @__PURE__ */ jsxs(Card, {
				padding: 2,
				radius: 2,
				tone: "inherit",
				children: [/* @__PURE__ */ jsxs(Flex, {
					align: "center",
					justify: "space-between",
					gap: 3,
					children: [
						/* @__PURE__ */ jsx(Box, {
							flex: 1,
							children: documentId && /* @__PURE__ */ jsx(UserDisplay, {
								userList,
								assignees,
								documentId,
								disabled: !userRoleCanDrop
							})
						}),
						validation.length > 0 ? /* @__PURE__ */ jsx(ValidationStatus, { validation }) : null,
						/* @__PURE__ */ jsx(DraftStatus, { document: item }),
						/* @__PURE__ */ jsx(PublishedStatus, { document: item }),
						/* @__PURE__ */ jsx(EditButton, {
							id: item._id,
							type: item._type,
							disabled: !userRoleCanDrop
						}),
						isLastState && states.length <= 3 ? /* @__PURE__ */ jsx(CompleteButton, {
							documentId,
							disabled: !userRoleCanDrop
						}) : null
					]
				}), isLastState && states.length > 3 ? /* @__PURE__ */ jsx(Stack, {
					paddingTop: 2,
					children: /* @__PURE__ */ jsx(CompleteButton, {
						documentId,
						disabled: !userRoleCanDrop
					})
				}) : null]
			})] })
		})
	})] });
}
function getStyle(draggableStyle, virtualItem) {
	let transform = `translateY(${virtualItem.start}px)`;
	if (draggableStyle && draggableStyle.transform) {
		let draggableTransformY = parseInt(draggableStyle.transform.split(",")[1].split("px")[0], 10);
		transform = `translateY(${virtualItem.start + draggableTransformY}px)`;
	}
	return {
		position: "absolute",
		top: 0,
		left: 0,
		width: "100%",
		height: `${virtualItem.size}px`,
		transform
	};
}
function DocumentList(props) {
	let { data = [], invalidDocumentIds, patchingIds, selectedSchemaTypes, selectedUserIds, state, states, toggleInvalidDocumentId, user, userList, userRoleCanDrop } = props, dataFiltered = useMemo(() => data.length ? filterItemsAndSort(data, state.id, selectedUserIds, selectedSchemaTypes) : [], [
		data,
		selectedSchemaTypes,
		selectedUserIds,
		state.id
	]), parentRef = useRef(null), virtualizer = useVirtualizer({
		count: dataFiltered.length,
		getScrollElement: () => parentRef.current,
		getItemKey: (index) => dataFiltered[index]?._metadata?.documentId ?? index,
		estimateSize: () => 115,
		overscan: 7,
		measureElement: (element) => element.getBoundingClientRect().height || 115
	});
	return !data.length || !dataFiltered.length ? null : /* @__PURE__ */ jsx("div", {
		ref: parentRef,
		style: {
			height: "100%",
			overflow: "auto",
			overflowAnchor: "none",
			scrollBehavior: "auto",
			paddingTop: 1
		},
		children: /* @__PURE__ */ jsx("div", {
			style: {
				height: `${virtualizer.getTotalSize()}px`,
				width: "100%",
				position: "relative"
			},
			children: virtualizer.getVirtualItems().map((virtualItem) => {
				let item = dataFiltered[virtualItem.index], { documentId, assignees } = item?._metadata ?? {}, isInvalid = invalidDocumentIds.includes(documentId), meInAssignees = user?.id ? assignees?.includes(user.id) : !1, isDragDisabled = patchingIds.includes(documentId) || !userRoleCanDrop || isInvalid || !(!state.requireAssignment || state.requireAssignment && meInAssignees);
				return /* @__PURE__ */ jsx(Draggable, {
					draggableId: documentId,
					index: virtualItem.index,
					isDragDisabled,
					children: (draggableProvided, draggableSnapshot) => /* @__PURE__ */ jsx("div", {
						ref: draggableProvided.innerRef,
						...draggableProvided.draggableProps,
						...draggableProvided.dragHandleProps,
						style: getStyle(draggableProvided.draggableProps.style, virtualItem),
						children: /* @__PURE__ */ jsx("div", {
							ref: virtualizer.measureElement,
							"data-index": virtualItem.index,
							children: /* @__PURE__ */ jsx(DocumentCard, {
								userRoleCanDrop,
								isDragDisabled,
								isPatching: patchingIds.includes(documentId),
								isDragging: draggableSnapshot.isDragging,
								item,
								toggleInvalidDocumentId,
								userList,
								states
							})
						})
					})
				}, virtualItem.key);
			})
		})
	});
}
function Filters(props) {
	let { uniqueAssignedUsers = [], selectedLocales, selectedUserIds, schemaTypes, selectedSchemaTypes, toggleSelectedUser, resetSelectedUsers, toggleSelectedSchemaType, toggleLocales, userLocales } = props, memoizedCurrentUser = useCurrentUser(), currentUser = useMemo(() => memoizedCurrentUser, [memoizedCurrentUser]), schema = useSchema(), onAddUserToFilter = useCallback((id) => {
		selectedUserIds.includes(id) || toggleSelectedUser(id);
	}, [selectedUserIds, toggleSelectedUser]), onRemoveUserFromFilter = useCallback((id) => {
		selectedUserIds.includes(id) && toggleSelectedUser(id);
	}, [selectedUserIds, toggleSelectedUser]), onClearUserFilter = useCallback(() => {
		resetSelectedUsers();
	}, [resetSelectedUsers]), meInUniqueAssignees = currentUser?.id && uniqueAssignedUsers.find((u) => u.id === currentUser.id), uniqueAssigneesNotMe = uniqueAssignedUsers.filter((u) => u.id !== currentUser?.id), shouldDisplayUserFilter = uniqueAssignedUsers.length > 5, localeFilterDisabled = userLocales && userLocales.length < 2, sortedLocales = userLocales?.sort((a, b) => (selectedLocales.includes(a) ? -1 : 1) - (selectedLocales.includes(b) ? -1 : 1)), UserFilter = () => /* @__PURE__ */ jsx(Card, {
		tone: "default",
		children: /* @__PURE__ */ jsx(MenuButton, {
			button: /* @__PURE__ */ jsx(Button, {
				padding: 3,
				fontSize: 1,
				text: "Filter Assignees",
				tone: "primary",
				icon: UserIcon
			}),
			id: "user-filters",
			popover: {
				portal: !0,
				placement: "top"
			},
			menu: /* @__PURE__ */ jsx(Menu, { children: /* @__PURE__ */ jsx(UserSelectMenu, {
				style: { maxHeight: "70dvh" },
				value: selectedUserIds,
				userList: uniqueAssignedUsers,
				onAdd: onAddUserToFilter,
				onRemove: onRemoveUserFromFilter,
				onClear: onClearUserFilter,
				labels: {
					addMe: "Filter mine",
					removeMe: "Clear mine",
					clear: "Clear filters"
				}
			}) })
		})
	}), SlimUserFilter = () => /* @__PURE__ */ jsx(Card, {
		tone: "inherit",
		children: /* @__PURE__ */ jsxs(Flex, {
			gap: 2,
			children: [
				meInUniqueAssignees && /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Button, {
					padding: 0,
					mode: selectedUserIds.includes(currentUser.id) ? "default" : "bleed",
					onClick: () => toggleSelectedUser(currentUser.id),
					children: /* @__PURE__ */ jsx(Flex, {
						padding: 1,
						align: "center",
						justify: "center",
						children: /* @__PURE__ */ jsx(UserAvatar, {
							user: currentUser.id,
							size: 1,
							withTooltip: !0
						})
					})
				}), /* @__PURE__ */ jsx(Card, {
					borderRight: !0,
					style: { height: 30 },
					tone: "inherit"
				})] }),
				uniqueAssigneesNotMe.map((user) => /* @__PURE__ */ jsx(Button, {
					padding: 0,
					mode: selectedUserIds.includes(user.id) ? "default" : "bleed",
					tone: selectedUserIds.includes(user.id) ? "primary" : "default",
					onClick: () => toggleSelectedUser(user.id),
					children: /* @__PURE__ */ jsx(Flex, {
						padding: 1,
						align: "center",
						justify: "center",
						children: /* @__PURE__ */ jsx(UserAvatar, {
							user,
							size: 1,
							withTooltip: !0
						})
					})
				}, user.id)),
				selectedUserIds.length > 0 && /* @__PURE__ */ jsx(Button, {
					padding: 3,
					fontSize: 1,
					text: "Clear",
					onClick: resetSelectedUsers,
					mode: "ghost",
					tone: "critical",
					icon: ResetIcon
				})
			]
		})
	}), LocaleFilter = () => /* @__PURE__ */ jsx(Card, {
		tone: "default",
		children: /* @__PURE__ */ jsx(MenuButton, {
			button: /* @__PURE__ */ jsx(Button, {
				padding: 3,
				fontSize: 1,
				text: "Filter Languages",
				tone: "primary",
				icon: EarthAmericasIcon,
				disabled: localeFilterDisabled
			}),
			popover: {
				portal: !0,
				placement: "top",
				animate: !0
			},
			id: "locale-filters",
			menu: /* @__PURE__ */ jsxs(Menu, {
				style: { maxHeight: "70dvh" },
				children: [/* @__PURE__ */ jsx(MenuItem, {
					fontSize: 1,
					onClick: () => toggleLocales(userLocales),
					disabled: localeFilterDisabled,
					tone: "positive",
					padding: 3,
					text: "Toggle all"
				}), sortedLocales?.map((locale, idx) => {
					let selected = selectedLocales.includes(locale);
					return /* @__PURE__ */ jsx(MenuItem, {
						text: new Intl.DisplayNames("en", { type: "language" }).of(locale),
						icon: selected ? /* @__PURE__ */ jsx(CheckmarkCircleIcon, { style: { color: "var(--card-badge-positive-icon-color)" } }) : CircleIcon,
						onClick: () => toggleLocales([locale])
					}, idx);
				})]
			})
		})
	});
	return /* @__PURE__ */ jsx(Card, {
		tone: "primary",
		padding: 2,
		borderBottom: !0,
		style: { overflowX: "hidden" },
		children: /* @__PURE__ */ jsxs(Flex, {
			align: "center",
			children: [/* @__PURE__ */ jsxs(Flex, {
				align: "center",
				gap: 4,
				flex: 1,
				children: [
					shouldDisplayUserFilter && /* @__PURE__ */ jsx(UserFilter, {}),
					!shouldDisplayUserFilter && /* @__PURE__ */ jsx(SlimUserFilter, {}),
					userLocales && /* @__PURE__ */ jsx(LocaleFilter, {})
				]
			}), schemaTypes.length > 1 && /* @__PURE__ */ jsx(Flex, {
				align: "center",
				gap: 1,
				children: schemaTypes.map((typeName) => {
					let schemaType = schema.get(typeName);
					return schemaType ? /* @__PURE__ */ jsx(Button, {
						padding: 3,
						fontSize: 1,
						text: schemaType?.title ?? typeName,
						icon: schemaType?.icon ?? void 0,
						mode: selectedSchemaTypes.includes(typeName) ? "default" : "ghost",
						onClick: () => toggleSelectedSchemaType(typeName)
					}, typeName) : null;
				})
			})]
		})
	});
}
function Status(props) {
	let { text, icon } = props;
	return /* @__PURE__ */ jsx(Tooltip, {
		portal: !0,
		content: /* @__PURE__ */ jsx(Box, {
			padding: 2,
			children: /* @__PURE__ */ jsx(Text, {
				size: 1,
				children: text
			})
		}),
		children: /* @__PURE__ */ jsx(Text, {
			size: 1,
			children: /* @__PURE__ */ jsx(icon, {})
		})
	});
}
const StyledStickyCard = styled(Card)(() => css`
    position: sticky;
    top: 0;
    z-index: 1;
  `);
function StateTitle(props) {
	let { state, requireAssignment, userRoleCanDrop, isDropDisabled, draggingFrom, documentCount } = props, tone = "default", isSource = draggingFrom === state.id;
	return draggingFrom && (tone = isDropDisabled || isSource ? "default" : "positive"), /* @__PURE__ */ jsx(StyledStickyCard, {
		paddingY: 4,
		padding: 3,
		tone: "inherit",
		children: /* @__PURE__ */ jsxs(Flex, {
			gap: 3,
			align: "center",
			children: [
				/* @__PURE__ */ jsx(Badge, {
					mode: draggingFrom && !isDropDisabled || isSource ? "default" : "outline",
					tone,
					muted: !userRoleCanDrop || isDropDisabled,
					children: state.title
				}),
				userRoleCanDrop ? null : /* @__PURE__ */ jsx(Status, {
					text: "You do not have permissions to move documents to this State",
					icon: InfoOutlineIcon
				}),
				requireAssignment ? /* @__PURE__ */ jsx(Status, {
					text: "You must be assigned to the document to move documents to this State",
					icon: UserIcon
				}) : null,
				/* @__PURE__ */ jsx(Box, {
					flex: 1,
					children: documentCount > 0 ? /* @__PURE__ */ jsx(Text, {
						weight: "semibold",
						align: "right",
						size: 1,
						children: documentCount
					}) : null
				})
			]
		})
	});
}
function generateMiddleValue(ranks) {
	if (!ranks.some((rank) => !rank)) return ranks;
	let firstUndefined = ranks.findIndex((rank) => !rank), firstDefinedAfter = ranks.findIndex((rank, index) => rank && index > firstUndefined), firstDefinedBefore = ranks.findLastIndex((rank, index) => rank && index < firstUndefined);
	if (firstDefinedAfter === -1 || firstDefinedBefore === -1) throw Error(`Unable to generate middle value between indexes ${firstDefinedBefore} and ${firstDefinedAfter}`);
	let beforeRank = ranks[firstDefinedBefore], afterRank = ranks[firstDefinedAfter];
	if (!beforeRank || beforeRank === void 0 || !afterRank || afterRank === void 0) throw Error(`Unable to generate middle value between indexes ${firstDefinedBefore} and ${firstDefinedAfter}`);
	let between = beforeRank.between(afterRank), middle = Math.floor((firstDefinedAfter + firstDefinedBefore) / 2);
	if (ranks[middle]) throw Error(`Should not have overwritten value at index ${middle}`);
	return ranks[middle] = between, ranks;
}
function generateMultipleOrderRanks(count, start, end) {
	let ranks = [...Array(count)], rankStart = start ?? LexoRank.min().genNext().genNext(), rankEnd = end ?? LexoRank.max().genPrev().genPrev();
	ranks[0] = rankStart, ranks[count - 1] = rankEnd;
	for (let i = 0; i < count; i++) ranks = generateMiddleValue(ranks);
	return ranks.sort((a, b) => a.toString().localeCompare(b.toString()));
}
const StyledFloatingCard = styled(Card)(() => css`
    position: fixed;
    bottom: 0;
    left: 0;
    z-index: 1000;
  `);
function FloatingCard({ children }) {
	let childrenHaveValues = Array.isArray(children) ? children.some(Boolean) : !!children;
	return /* @__PURE__ */ jsx(AnimatePresence, { children: childrenHaveValues ? /* @__PURE__ */ jsx(motion.div, {
		initial: { opacity: 0 },
		animate: { opacity: 1 },
		exit: { opacity: 0 },
		children: /* @__PURE__ */ jsx(StyledFloatingCard, {
			shadow: 3,
			padding: 3,
			margin: 3,
			radius: 3,
			children: /* @__PURE__ */ jsx(Grid, {
				gap: 2,
				children
			})
		})
	}, "floater") : null });
}
function Verify(props) {
	let { data, userList, states } = props, client = useClient({ apiVersion: API_VERSION }), toast = useToast(), documentsWithoutValidMetadataIds = data?.length ? data.reduce((acc, cur) => {
		let { documentId, state } = cur._metadata ?? {};
		return !states.find((s) => s.id === state) && documentId ? [...acc, documentId] : acc;
	}, []) : [], documentsWithInvalidUserIds = data?.length && userList?.length ? data.reduce((acc, cur) => {
		let { documentId, assignees } = cur._metadata ?? {};
		return assignees?.length && !assignees?.every((a) => userList.find((u) => u.id === a)) && documentId ? [...acc, documentId] : acc;
	}, []) : [], documentsWithoutOrderIds = data?.length ? data.reduce((acc, cur) => {
		let { documentId, orderRank } = cur._metadata ?? {};
		return !orderRank && documentId ? [...acc, documentId] : acc;
	}, []) : [], documentsWithDuplicatedOrderIds = data?.length ? data.reduce((acc, cur) => {
		let { documentId, orderRank } = cur._metadata ?? {};
		return orderRank && data.filter((d) => d._metadata?.orderRank === orderRank).length > 1 && documentId ? [...acc, documentId] : acc;
	}, []) : [], correctDocuments = React.useCallback(async (ids) => {
		toast.push({
			title: "Correcting...",
			status: "info"
		}), await ids.reduce((item, documentId) => item.patch(`workflow-metadata.${documentId}`, { set: { state: states[0].id } }), client.transaction()).commit(), toast.push({
			title: `Corrected ${ids.length === 1 ? "1 Document" : `${ids.length} Documents`}`,
			status: "success"
		});
	}, [
		client,
		states,
		toast
	]), removeUsersFromDocuments = React.useCallback(async (ids) => {
		toast.push({
			title: "Removing users...",
			status: "info"
		}), await ids.reduce((item, documentId) => {
			let { assignees } = data.find((d) => d._id === documentId)?._metadata ?? {}, validAssignees = assignees?.length ? assignees.filter((a) => userList.find((u) => u.id === a)?.id) : [];
			return item.patch(`workflow-metadata.${documentId}`, { set: { assignees: validAssignees } });
		}, client.transaction()).commit(), toast.push({
			title: `Corrected ${ids.length === 1 ? "1 Document" : `${ids.length} Documents`}`,
			status: "success"
		});
	}, [
		client,
		data,
		toast,
		userList
	]), addOrderToDocuments = React.useCallback(async (ids) => {
		toast.push({
			title: "Adding ordering...",
			status: "info"
		});
		let [firstOrder, secondOrder] = [...data].slice(0, 2).map((d) => d._metadata?.orderRank), minLexo = firstOrder ? LexoRank.parse(firstOrder) : void 0, maxLexo = secondOrder ? LexoRank.parse(secondOrder) : void 0, ranks = generateMultipleOrderRanks(ids.length, minLexo, maxLexo), tx = client.transaction();
		for (let index = 0; index < ids.length; index += 1) tx.patch(`workflow-metadata.${ids[index]}`, { set: { orderRank: ranks[index].toString() } });
		await tx.commit(), toast.push({
			title: `Added order to ${ids.length === 1 ? "1 Document" : `${ids.length} Documents`}`,
			status: "success"
		});
	}, [
		data,
		client,
		toast
	]), resetOrderOfAllDocuments = React.useCallback(async (ids) => {
		toast.push({
			title: "Adding ordering...",
			status: "info"
		});
		let ranks = generateMultipleOrderRanks(ids.length), tx = client.transaction();
		for (let index = 0; index < ids.length; index += 1) tx.patch(`workflow-metadata.${ids[index]}`, { set: { orderRank: ranks[index].toString() } });
		await tx.commit(), toast.push({
			title: `Added order to ${ids.length === 1 ? "1 Document" : `${ids.length} Documents`}`,
			status: "success"
		});
	}, [
		data,
		client,
		toast
	]), orphanedMetadataDocumentIds = React.useMemo(() => data.length ? data.filter((doc) => !doc?._id).map((doc) => doc._metadata.documentId) : [], [data]), handleOrphans = React.useCallback(() => {
		toast.push({
			title: "Removing orphaned metadata...",
			status: "info"
		});
		let tx = client.transaction();
		orphanedMetadataDocumentIds.forEach((id) => {
			tx.delete(`workflow-metadata.${id}`);
		}), tx.commit(), toast.push({
			title: `Removed ${orphanedMetadataDocumentIds.length} orphaned metadata documents`,
			status: "success"
		});
	}, [
		client,
		orphanedMetadataDocumentIds,
		toast
	]);
	return /* @__PURE__ */ jsxs(FloatingCard, { children: [
		documentsWithoutValidMetadataIds.length > 0 ? /* @__PURE__ */ jsx(Button, {
			tone: "caution",
			mode: "ghost",
			onClick: () => correctDocuments(documentsWithoutValidMetadataIds),
			text: documentsWithoutValidMetadataIds.length === 1 ? "Correct 1 Document State" : `Correct ${documentsWithoutValidMetadataIds.length} Document States`
		}) : null,
		documentsWithInvalidUserIds.length > 0 ? /* @__PURE__ */ jsx(Button, {
			tone: "caution",
			mode: "ghost",
			onClick: () => removeUsersFromDocuments(documentsWithInvalidUserIds),
			text: documentsWithInvalidUserIds.length === 1 ? "Remove Invalid Users from 1 Document" : `Remove Invalid Users from ${documentsWithInvalidUserIds.length} Documents`
		}) : null,
		documentsWithoutOrderIds.length > 0 ? /* @__PURE__ */ jsx(Button, {
			tone: "caution",
			mode: "ghost",
			onClick: () => addOrderToDocuments(documentsWithoutOrderIds),
			text: documentsWithoutOrderIds.length === 1 ? "Set Order for 1 Document" : `Set Order for ${documentsWithoutOrderIds.length} Documents`
		}) : null,
		documentsWithDuplicatedOrderIds.length > 0 ? /* @__PURE__ */ jsxs(Fragment, { children: [/* @__PURE__ */ jsx(Button, {
			tone: "caution",
			mode: "ghost",
			onClick: () => addOrderToDocuments(documentsWithDuplicatedOrderIds),
			text: documentsWithDuplicatedOrderIds.length === 1 ? "Set Unique Order for 1 Document" : `Set Unique Order for ${documentsWithDuplicatedOrderIds.length} Documents`
		}), /* @__PURE__ */ jsx(Button, {
			tone: "caution",
			mode: "ghost",
			onClick: () => resetOrderOfAllDocuments(data.map((doc) => String(doc._metadata?.documentId))),
			text: data.length === 1 ? "Reset Order for 1 Document" : `Reset Order for all ${data.length} Documents`
		})] }) : null,
		orphanedMetadataDocumentIds.length > 0 ? /* @__PURE__ */ jsx(Button, {
			text: "Cleanup orphaned metadata",
			onClick: handleOrphans,
			tone: "caution",
			mode: "ghost"
		}) : null
	] });
}
function WorkflowTool(props) {
	let { schemaTypes = [], states = [], filters = null } = props?.tool?.options ?? {}, [patchingIds, setPatchingIds] = useState([]), [draggingFrom, setDraggingFrom] = useState(""), [undroppableStates, setUndroppableStates] = useState([]), [selectedSchemaTypes, setSelectedSchemaTypes] = useState(schemaTypes), toast = useToast(), theme = useTheme(), defaultCardTone = useMemo(() => theme.sanity.color.dark, [theme]) ? "default" : "transparent", userList = useProjectUsers({ apiVersion: API_VERSION }), user = useCurrentUser(), userRoleNames = useMemo(() => user?.roles?.length ? user.roles.map((r) => r.name) : [], [user]), filterOptions = useMemo(() => filters?.(user), [filters, user]), userLocales = filterOptions?.locales, LOCALE_FILTER_STORAGE_KEY = "studio.plugin.workflow.locale-filter", [selectedLocales, setSelectedLocales] = useState(() => {
		if (typeof window < "u") {
			let storedLocales = localStorage.getItem(LOCALE_FILTER_STORAGE_KEY);
			if (storedLocales) return JSON.parse(storedLocales);
		}
		return filterOptions?.locales[0] ? [filterOptions.locales[0]] : [];
	}), { workflowData, operations } = useWorkflowDocuments(schemaTypes, selectedLocales ? { locales: selectedLocales } : void 0), { data, loading, error } = workflowData, { move } = operations, handleDragStart = useCallback((start) => {
		let { draggableId, source } = start, { droppableId: currentStateId } = source;
		setDraggingFrom(currentStateId);
		let document = data.find((item) => item._metadata?.documentId === draggableId), state = states.find((s) => s.id === currentStateId);
		if (!document || !state) return;
		let undroppableStateIds = [], statesThatRequireAssignmentIds = states.filter((s) => s.requireAssignment).map((s) => s.id);
		if (statesThatRequireAssignmentIds.length) {
			let documentAssignees = document._metadata?.assignees ?? [];
			user?.id && documentAssignees.includes(user.id) || undroppableStateIds.push(...statesThatRequireAssignmentIds);
		}
		let statesThatCannotBeTransitionedToIds = state.transitions && state.transitions.length ? states.filter((s) => !state.transitions?.includes(s.id)).map((s) => s.id) : [];
		statesThatCannotBeTransitionedToIds.length && undroppableStateIds.push(...statesThatCannotBeTransitionedToIds);
		let undroppableExceptSelf = undroppableStateIds.filter((id) => id !== currentStateId);
		undroppableExceptSelf.length && setUndroppableStates(undroppableExceptSelf);
	}, [
		data,
		states,
		user
	]), handleDragEnd = useCallback(async (result) => {
		setUndroppableStates([]), setDraggingFrom("");
		let { draggableId, source, destination } = result;
		if (!destination || destination.droppableId === source.droppableId && destination.index === source.index) return;
		let destinationStateItems = [...filterItemsAndSort(data, destination.droppableId, [], null)], destinationStateIndex = states.findIndex((s) => s.id === destination.droppableId), globalStateMinimumRank = data[0]._metadata.orderRank, globalStateMaximumRank = data[data.length - 1]._metadata.orderRank, newOrder;
		if (!destinationStateItems.length) newOrder = destinationStateIndex === 0 ? LexoRank.min().toString() : LexoRank.min().genNext().toString();
		else if (destination.index === 0) {
			let firstItemOrderRank = [...destinationStateItems].shift()?._metadata?.orderRank;
			newOrder = firstItemOrderRank && typeof firstItemOrderRank == "string" ? LexoRank.parse(firstItemOrderRank).genPrev().toString() : destinationStateIndex === 0 ? LexoRank.min().toString() : LexoRank.parse(globalStateMinimumRank).between(LexoRank.min()).toString();
		} else if (destination.index + 1 === destinationStateItems.length) {
			let lastItemOrderRank = [...destinationStateItems].pop()?._metadata?.orderRank;
			newOrder = lastItemOrderRank && typeof lastItemOrderRank == "string" ? LexoRank.parse(lastItemOrderRank).genNext().toString() : destinationStateIndex === states.length - 1 ? LexoRank.max().toString() : LexoRank.parse(globalStateMaximumRank).between(LexoRank.min()).toString();
		} else {
			let itemBeforeRank = destinationStateItems[destination.index - 1]?._metadata?.orderRank, itemBeforeRankParsed;
			itemBeforeRankParsed = itemBeforeRank ? LexoRank.parse(itemBeforeRank) : destinationStateIndex === 0 ? LexoRank.min() : LexoRank.parse(globalStateMinimumRank);
			let itemAfterRank = destinationStateItems[destination.index]?._metadata?.orderRank, itemAfterRankParsed;
			itemAfterRankParsed = itemAfterRank ? LexoRank.parse(itemAfterRank) : destinationStateIndex === states.length - 1 ? LexoRank.max() : LexoRank.parse(globalStateMaximumRank), newOrder = itemBeforeRankParsed.between(itemAfterRankParsed).toString();
		}
		setPatchingIds([...patchingIds, draggableId]), toast.push({
			status: "info",
			title: "Updating document state..."
		}), await move(draggableId, destination, states, newOrder), setPatchingIds((ids) => ids.filter((id) => id !== draggableId));
	}, [
		data,
		patchingIds,
		toast,
		move,
		states
	]), toggleLocales = useCallback((locales) => {
		setSelectedLocales((prev) => {
			let updatedLocales = Array.from(locales.reduce((set, locale) => (set.has(locale) ? set.delete(locale) : set.add(locale), set), new Set(prev)));
			return localStorage.setItem(LOCALE_FILTER_STORAGE_KEY, JSON.stringify(updatedLocales)), updatedLocales;
		});
	}, []), uniqueAssignedUsers = useMemo(() => {
		let uniqueUserIds = data.reduce((acc, item) => {
			let { assignees = [] } = item._metadata ?? {}, newAssignees = assignees?.length ? assignees.filter((a) => !acc.includes(a)) : [];
			return newAssignees.length ? [...acc, ...newAssignees] : acc;
		}, []);
		return userList.filter((u) => uniqueUserIds.includes(u.id));
	}, [data, userList]), [selectedUserIds, setSelectedUserIds] = useState(uniqueAssignedUsers.map((u) => u.id)), toggleSelectedUser = useCallback((userId) => {
		setSelectedUserIds((prev) => prev.includes(userId) ? prev.filter((u) => u !== userId) : [...prev, userId]);
	}, []), resetSelectedUsers = useCallback(() => {
		setSelectedUserIds([]);
	}, []), toggleSelectedSchemaType = useCallback((schemaType) => {
		setSelectedSchemaTypes((prev) => prev.includes(schemaType) ? prev.filter((u) => u !== schemaType) : [...prev, schemaType]);
	}, []), [invalidDocumentIds, setInvalidDocumentIds] = useState([]), toggleInvalidDocumentId = useCallback((docId, action) => {
		setInvalidDocumentIds((prev) => action === "ADD" ? [...prev, docId] : prev.filter((id) => id !== docId));
	}, []), Clone = useCallback((provided, snapshot, rubric) => {
		let item = data.find((doc) => doc?._metadata?.documentId === rubric.draggableId);
		return /* @__PURE__ */ jsx("div", {
			...provided.draggableProps,
			...provided.dragHandleProps,
			ref: provided.innerRef,
			children: item ? /* @__PURE__ */ jsx(DocumentCard, {
				isDragDisabled: !1,
				isPatching: !1,
				userRoleCanDrop: !0,
				isDragging: snapshot.isDragging,
				item,
				states,
				toggleInvalidDocumentId,
				userList
			}) : /* @__PURE__ */ jsx(Feedback, {
				title: "Item not found",
				tone: "caution"
			})
		});
	}, [
		data,
		states,
		toggleInvalidDocumentId,
		userList
	]);
	return states?.length ? error && !data.length ? /* @__PURE__ */ jsx(Container, {
		width: 1,
		padding: 5,
		children: /* @__PURE__ */ jsx(Feedback, {
			tone: "critical",
			title: "Error querying for Workflow documents"
		})
	}) : /* @__PURE__ */ jsxs(Flex, {
		direction: "column",
		height: "fill",
		overflow: "hidden",
		children: [
			/* @__PURE__ */ jsx(Verify, {
				data,
				userList,
				states
			}),
			/* @__PURE__ */ jsx(Filters, {
				uniqueAssignedUsers,
				selectedUserIds,
				toggleSelectedUser,
				resetSelectedUsers,
				schemaTypes,
				selectedSchemaTypes,
				toggleSelectedSchemaType,
				selectedLocales,
				toggleLocales,
				userLocales
			}),
			/* @__PURE__ */ jsx(DragDropContext, {
				onDragStart: handleDragStart,
				onDragEnd: handleDragEnd,
				children: /* @__PURE__ */ jsx(Grid, {
					columns: states.length,
					height: "fill",
					children: states.map((state, stateIndex) => {
						let userRoleCanDrop = !state?.roles?.length || arraysContainMatchingString(state.roles, userRoleNames), isDropDisabled = !userRoleCanDrop || undroppableStates.includes(state.id), documentCount = filterItemsAndSort(data, state.id, selectedUserIds, selectedSchemaTypes).length;
						return /* @__PURE__ */ jsx(Card, {
							borderLeft: stateIndex > 0,
							tone: defaultCardTone,
							children: /* @__PURE__ */ jsxs(Flex, {
								direction: "column",
								height: "fill",
								children: [/* @__PURE__ */ jsx(StateTitle, {
									state,
									requireAssignment: state.requireAssignment ?? !1,
									userRoleCanDrop,
									isDropDisabled,
									draggingFrom,
									documentCount: selectedLocales.length > 0 ? documentCount : 0
								}), /* @__PURE__ */ jsx(Box, {
									flex: 1,
									children: /* @__PURE__ */ jsx(Droppable, {
										droppableId: state.id,
										isDropDisabled,
										mode: "virtual",
										renderClone: Clone,
										children: (provided, snapshot) => /* @__PURE__ */ jsxs(Card, {
											ref: provided.innerRef,
											tone: snapshot.isDraggingOver ? "primary" : defaultCardTone,
											height: "fill",
											children: [
												loading && /* @__PURE__ */ jsx(Flex, {
													padding: 5,
													align: "center",
													justify: "center",
													children: /* @__PURE__ */ jsx(Spinner, { muted: !0 })
												}),
												!loading && selectedLocales.length === 0 && /* @__PURE__ */ jsx(Flex, {
													align: "center",
													justify: "center",
													height: "fill",
													padding: 6,
													children: /* @__PURE__ */ jsxs(Text, {
														size: 3,
														align: "center",
														children: [
															"No documents found.",
															/* @__PURE__ */ jsx("br", {}),
															" Have you selected a language in the filter?"
														]
													})
												}),
												selectedLocales.length > 0 && /* @__PURE__ */ jsx(DocumentList, {
													data,
													invalidDocumentIds,
													patchingIds,
													selectedSchemaTypes,
													selectedUserIds,
													state,
													states,
													toggleInvalidDocumentId,
													user,
													userList,
													userRoleCanDrop
												})
											]
										})
									})
								})]
							})
						}, state.id);
					})
				})
			})
		]
	}) : /* @__PURE__ */ jsx(Container, {
		width: 1,
		padding: 5,
		children: /* @__PURE__ */ jsx(Feedback, {
			tone: "caution",
			title: "Plugin options error",
			description: "No States defined in plugin config"
		})
	});
}
const workflowTool = (options) => ({
	name: "workflow",
	title: "Workflow",
	component: WorkflowTool,
	icon: SplitVerticalIcon,
	options
}), workflow = definePlugin((config = DEFAULT_CONFIG) => {
	let { schemaTypes, states, filters } = {
		...DEFAULT_CONFIG,
		...config
	};
	if (!states?.length) throw Error("Workflow plugin: Missing \"states\" in config");
	if (!schemaTypes?.length) throw Error("Workflow plugin: Missing \"schemaTypes\" in config");
	return {
		name: "sanity-plugin-workflow",
		schema: { types: [workflow_metadata_default(states)] },
		studio: { components: { layout: (props) => WorkflowProvider({
			...props,
			workflow: {
				schemaTypes,
				states,
				filters
			}
		}) } },
		form: { components: { input: (props) => props.id === "root" && isObjectInputProps(props) && schemaTypes.includes(props.schemaType.name) ? WorkflowSignal(props) : props.renderDefault(props) } },
		document: {
			actions: (prev, context) => schemaTypes.includes(context.schemaType) ? [
				(props) => BeginWorkflow(props),
				(props) => AssignWorkflow(props),
				...states.map((state) => (props) => UpdateWorkflow(props, state)),
				(props) => CompleteWorkflow(props),
				...prev
			] : prev,
			badges: (prev, context) => {
				if (!schemaTypes.includes(context.schemaType)) return prev;
				let { documentId, currentUser } = context;
				return documentId ? [
					() => StateBadge(documentId),
					() => AssigneesBadge(documentId, currentUser),
					...prev
				] : prev;
			}
		},
		tools: [workflowTool({
			schemaTypes,
			states,
			filters
		})]
	};
});
export { workflow };

//# sourceMappingURL=index.js.map